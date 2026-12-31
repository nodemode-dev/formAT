import { NOT_ANSWERING, run } from './engine-client/api';
import { EventStream, type EngineEvent } from './engine-client/events';
import { watchEngine } from './engine-client/watch';
import { AppState, type Account, type ArtifactRef, type ArtifactSummary, type Citation, type ContentBlock, type FileComment, type MarketplaceInfo, type PluginSummary, type ProjectSummary, type SkillSummary, type ConnectorInfo, type Conversation, type FileInfo, type KeyStatus, type Message, type Model, type Settings, type View } from './state/app-state';
import { ChatView } from './ui/chat-view';
import { Composer } from './ui/composer';
import { el, modKey, q, setAttr, setText, writePref } from './ui/dom';
import { ui } from './ui/icons-ft';
import { closeMenus, openMenu } from './ui/menu';
import { Palette } from './ui/palette';
import { type OutputFile, SidePanel, type Used } from './ui/side-panel';
import type { TaskItem } from './ui/tool-cards';
import { Sidebar } from './ui/sidebar';
import { SidebarSeam } from './ui/sidebar-seam';
import { AGENT_PROGRAMS, TerminalDock, type ProgramKind } from './ui/terminal-dock';
import { ArtifactPanel } from './ui/artifact-panel';
import { ChatTabs } from './ui/chat-tabs';
import { AppsPane } from './ui/apps-pane';
import { FilesPane } from './ui/files-pane';
import { announceEntry } from './ui/desktop-entry';
import { scaleChord, zoomIn, zoomOut, zoomReset } from './ui/ui-scale';
import { interceptDownloads, setDesktop } from './ui/save';
import { BrowserPane, type BrowserStatus } from './ui/browser-pane';
import { ProjectsView } from './ui/projects-view';
import { CustomizeView } from './ui/customize-view';
import { MemoryPanel } from './ui/memory-panel';
import { PrefsWindow } from './ui/prefs-window';
import { ArtifactsView, SettingsView, type InfoLike, type SettingsSection } from './ui/views';
import { ScheduledView, type ScheduleSummary } from './ui/scheduled-view';
import { BackgroundPanel } from './ui/background-panel';
import { FindBar } from './ui/find-bar';
import { EngineNote } from './ui/engine-note';
import { mountMenus, type AppMenus } from './ui/app-menu';
import { CaptionButtons } from './ui/caption-buttons';
import { takeSharedFiles } from './ui/android';
import { formatKeys } from './ui/commands';
import { demoConversation, demoPage, type DemoDef } from './demos';
import { deleteChat } from './ui/confirm';
import { AgentConsent, type ConsentRequest } from './ui/agent-consent';
import { bindWeatherButton } from './ui/weather-button';
import { WeatherPicker } from './ui/weather-picker';
import { CHOICES, FALLING, kindOf, readChoice, setChoice, type Choice } from './weather/choice';
import { askAgain, keepSky, placeKnown } from './weather/keeper';
import { WeatherLayer } from './weather/layer';
import { Mood } from './weather/mood';

type Layout = 'sidebar' | 'panel' | 'term';
const PREF: Record<Layout, string> = { sidebar: 'format.sidebar', panel: 'format.panel', term: 'format.terminal' };
const SETTINGS: Record<'account' | 'appearance' | 'agent' | 'keys' | 'providers' | 'about', SettingsSection> = { account: 'Account', appearance: 'Appearance', agent: 'Agent', keys: 'API keys', providers: 'Providers', about: 'About' };

export class App {
  readonly state = new AppState();
  private readonly mood = new Mood(this.state);
  private shell: HTMLElement;
  private sidebar: Sidebar;
  private seam: SidebarSeam;
  private composer: Composer;
  private chat: ChatView;
  private dock: TerminalDock;
  private firstTab: { kind: ProgramKind; install: boolean } | undefined;
  private palette: Palette;
  private panel: SidePanel;
  private artifact: ArtifactPanel;
  private tabs: ChatTabs;
  private filesPane: FilesPane;
  private browserPane: BrowserPane;
  private appsPane: AppsPane;
  private projectsView: ProjectsView;
  private customizeView: CustomizeView;
  private memoryPanel: MemoryPanel;
  private gallery: ArtifactsView;
  private scheduledView: ScheduledView;
  private background: BackgroundPanel;
  private find: FindBar;
  private engineNote: EngineNote;
  private picker: WeatherPicker;
  private outputsSeq = 0;
  private agentConsent = new AgentConsent();
  private prefs: PrefsWindow;
  private settingsView: SettingsView;
  private pages = new Map<View, HTMLElement>();
  private title: HTMLElement;
  private stream = new EventStream();
  private menus: AppMenus;

  constructor(host: HTMLElement) {
    const html = document.documentElement;
    this.shell = el(`<div class="ft-app">
      <div class="ft-main">
        <header class="ft-topbar">
          <nav class="ft-menubar" aria-label="Main menu"></nav>
          <button type="button" class="ft-crumb" title="Open the project" hidden></button><span class="ft-crumb-sep" aria-hidden="true" hidden>/</span>
          <button type="button" class="ft-title-btn" data-menu-anchor aria-label="Chat options"><span class="ft-title-text">New chat</span><span class="ft-title-demo" hidden>Demo</span>${ui('chevronDown', 14)}</button>
          <span class="ft-topbar-spacer"></span>
          <button type="button" class="ft-icon-btn ft-weather-toggle" aria-haspopup="dialog" aria-expanded="false"></button>
          <button type="button" class="ft-icon-btn ft-bg-toggle" aria-label="Background work" aria-expanded="false" title="Background: what is running now">${ui('activity')}<span class="ft-bg-badge" aria-hidden="true"></span></button>
          <button type="button" class="ft-icon-btn ft-term-toggle" aria-label="Toggle terminal" title="Terminal (${modKey}J)">${ui('terminal')}</button>
          <button type="button" class="ft-icon-btn ft-browser-toggle" aria-label="Browser" title="Built-in browser">${ui('globe')}<span class="ft-browser-dot" aria-hidden="true"></span></button>
          <button type="button" class="ft-icon-btn ft-apps-toggle" aria-label="Form apps" title="Form apps beside the chat">${ui('projects')}</button>
          <button type="button" class="ft-icon-btn ft-files-toggle" aria-label="Files" title="Files in this chat's folder">${ui('folder')}</button>
          <button type="button" class="ft-icon-btn ft-panel-toggle" aria-label="Outputs" title="Outputs (${modKey}.)">${ui('outputs')}</button>
          <button type="button" class="ft-icon-btn ft-settings-open" data-prefs-open aria-label="Settings" aria-haspopup="dialog" aria-expanded="false" title="Settings (${modKey},)">${ui('settings', 16)}</button>
        </header>
        <div class="ft-tabs-slot"></div>
        <div class="ft-body"><div class="ft-center"></div></div>
      </div>
    </div>`);
    this.title = q(this.shell, '.ft-title-text');
    this.sidebar = new Sidebar(this.state, {
      newChat: () => this.newChat(),
      openChat: (id) => void this.openListed(id),
      setView: (v) => this.setView(v),
      toggle: () => this.toggle('sidebar'),
      toggleTerminal: () => this.toggle('term'),
      openPalette: () => this.palette.open(),
      renamed: () => undefined,
      openSettings: (s) => this.openSettings(s),
    });
    this.composer = new Composer(this.state, {
      send: (t, f, c) => this.send(t, f, c),
      edit: async (t, id) => {
        if (!this.state.activeId) return;
        try { await run('chat.edit', { conversationId: this.state.activeId, text: t, messageId: id }); } catch (err) { this.composer.showError(err instanceof Error ? err.message : String(err)); }
      },
      stop: () => { if (this.state.activeId) void run('chat.stop', { conversationId: this.state.activeId }); },
      isRunning: () => !!this.state.activeId && this.state.running.has(this.state.activeId),
      openCustomize: () => this.setView('customize'),
      openKeys: () => this.openSettings('keys'),
      openAgent: () => this.openSettings('agent'),
      checkModels: (fresh) => this.loadModels(fresh).catch(() => undefined),
    });
    this.chat = new ChatView(this.state, this.composer, {
      retry: () => { if (this.state.activeId) void run('chat.retry', { conversationId: this.state.activeId }); },
      edit: (t, id) => this.composer.startEdit(t, id),
      branch: (id) => {
        if (!this.state.activeId) return;
        run('chat.branch', { conversationId: this.state.activeId, messageId: id }).catch((err) => this.composer.showError(err instanceof Error ? err.message : String(err)));
      },
      approve: (toolUseId, decision) => {
        (decision === 'all' ? run('settings.set', { key: 'permissionMode', value: 'auto' })
          : decision === 'chat' ? run('conversation.allowAll', { id: this.state.activeId, on: true })
            : run('tool.approve', { toolUseId, decision }))
          .catch((err) => this.composer.showError(err instanceof Error ? err.message : String(err)));
      },
      answer: (toolUseId, answer) => {
        run('tool.answer', { toolUseId, answer }).catch((err) => this.composer.showError(err instanceof Error ? err.message : String(err)));
      },
      openArtifact: (id, version) => this.openArtifact(id, version),
      openFile: (path) => this.openFiles(path),
      leaveProject: () => this.setDraftProject(null),
      chatId: () => this.state.activeId ?? '',
    });
    this.customizeView = new CustomizeView(this.state, { tryInChat: (name) => { this.newChat(); this.composer.useSkill(name); }, createPlugin: () => { this.newChat(); this.composer.startPlugin(); },
      skillChat: (name) => { this.newChat(); this.composer.startSkill(name); } });
    this.memoryPanel = new MemoryPanel(this.state);
    this.projectsView = new ProjectsView(this.state, {
      openChat: (id) => void this.openChat(id),
      newChatIn: (pid) => { this.newChat(); this.setDraftProject(pid); },
    });
    this.artifact = new ArtifactPanel(() => this.closeArtifact(), (c) => this.composer.addComment(c));
    this.filesPane = new FilesPane({ close: () => this.closeSide(), comment: (c) => this.composer.addComment(c),
      substrate: (cid) => { this.setSide('apps'); void this.appsPane.openChat(cid); } });
    this.browserPane = new BrowserPane(() => this.closeSide(), (s) => {
      const want = s.open ? 'open' : 'closed';
      if (document.documentElement.dataset.ftBrowser !== want) document.documentElement.dataset.ftBrowser = want;
    });
    this.state.on('active', () => {
      this.composer.dropComments();
      if (this.filesPane.conversationId && this.filesPane.conversationId !== this.state.activeId) {
        if (this.side() === 'files') this.closeSide();
        this.filesPane.reset();
      }
    });
    this.gallery = new ArtifactsView((a) => void this.openFromGallery(a), (id) => void this.openChat(id));
    this.state.on('active', () => {
      if (this.artifact.conversationId && this.artifact.conversationId !== this.state.activeId) this.closeArtifact();
    });
    this.state.on('messages', () => this.updateContext());
    this.state.on('active', () => this.updateContext());
    this.state.on('settings', () => this.updateContext());
    this.prefs = new PrefsWindow('Settings');
    this.settingsView = new SettingsView(this.state, this.prefs, this.memoryPanel.root, () => void this.loadModels().catch(() => undefined), {
      terminal: (engine, install) => { this.prefs.close(); this.agentTab(engine === 'claude-code' ? 'claude' : engine, install); },
      research: () => this.composer.researchOn,
      setResearch: (on) => this.composer.setResearch(on, false),
      checkModels: (fresh) => this.loadModels(fresh).catch(() => undefined),
      checkKeys: async () => {
        this.state.keys = await run<Record<string, KeyStatus>>('keys.status');
        this.state.emit('keys');
        this.state.emit('settings');
      },
    });
    const panel = new SidePanel(() => this.toggle('panel', false), (p) => this.openFiles(p));
    this.panel = panel;
    this.state.on('active', () => this.refreshOutputs());
    this.dock = new TerminalDock(() => this.toggle('term', false), (e) => this.menus.commands.forEvent(e)?.id === 'toggle-terminal', () => this.openSettings('providers'),
      () => { const engine = this.state.settings.chatEngine; return engine === 'codex' || engine === 'antigravity' ? engine : 'claude'; });
    this.palette = new Palette(this.state, () => [
      { label: 'New chat', icon: 'plus', hint: this.menus.keyLabel('new-chat'), run: () => this.newChat() },
      { label: 'Toggle sidebar', icon: 'sidebar', hint: this.menus.keyLabel('toggle-sidebar'), run: () => this.toggle('sidebar') },
      { label: 'Toggle outputs', icon: 'outputs', hint: this.menus.keyLabel('toggle-outputs'), run: () => this.toggle('panel') },
      { label: 'Artifacts', icon: 'artifacts', run: () => this.setView('artifacts') },
      { label: 'Projects', icon: 'projects', run: () => this.setView('projects') },
      { label: 'Scheduled', icon: 'clock', run: () => this.setView('scheduled') },
      { label: 'Find in page', icon: 'search', hint: this.menus.keyLabel('find'), run: () => this.find.open() },
      { label: 'Background work', icon: 'activity', run: () => this.background.toggle(q(this.shell, '.ft-bg-toggle')) },
      { label: 'Files in this chat', icon: 'folder', run: () => this.toggleFiles() },
      { label: 'Browser', icon: 'globe', run: () => this.toggleBrowser() },
      { label: 'Choose who answers: Claude Code, Codex or Antigravity', icon: 'terminal', run: () => this.openSettings('agent') },
      { label: 'API keys', icon: 'key', run: () => this.openSettings('keys') },
      { label: 'Keyboard shortcuts', icon: 'customize', hint: this.menus.keyLabel('shortcuts'), run: () => this.shortcuts() },
      { label: 'Summarize earlier messages', icon: 'compress', run: () => this.compactNow() },
      { label: 'Account', icon: 'user', run: () => this.openSettings('account') },
      { label: 'Toggle terminal', icon: 'terminal', hint: this.menus.keyLabel('toggle-terminal'), run: () => this.toggle('term') },
      ...AGENT_PROGRAMS.map(([kind, title]) => ({ label: `Open ${title}`, icon: 'terminal' as const, run: () => this.agentTab(kind, false) })),
      ...AGENT_PROGRAMS.map(([kind, title]) => ({ label: `Install ${title}`, icon: 'download' as const, run: () => this.agentTab(kind, true) })),
      { label: 'Settings', icon: 'settings', run: () => this.openSettings() },
      { label: 'Zoom in', icon: 'plus', hint: this.menus.keyLabel('zoom-in'), run: () => void zoomIn() },
      { label: 'Zoom out', icon: 'search', hint: this.menus.keyLabel('zoom-out'), run: () => void zoomOut() },
      { label: 'Actual size', icon: 'search', hint: this.menus.keyLabel('zoom-reset'), run: () => void zoomReset() },
      { label: 'Customize', icon: 'customize', run: () => this.setView('customize') },
      { label: 'Weather in chats', icon: 'snow', run: () => this.picker.open(q(this.shell, '.ft-weather-toggle')) },
      ...([['auto', 'weather by season'], ['local', 'local weather'], ...FALLING.map((w) => [w.id, w.label.toLowerCase()])] as Array<[Choice, string]>).filter(([id]) => CHOICES.some((c) => c.id === id)).map(([id, name]) => ({ label: `${readChoice() === id ? 'Turn off' : 'Turn on'} ${name} in chats`, icon: kindOf(id).icon, run: () => this.pickWeather(readChoice() === id ? 'off' : id) })),
    ], (id) => void this.openChat(id));

    this.shell.insertBefore(this.sidebar.root, this.shell.firstChild);
    this.seam = new SidebarSeam((open) => this.toggle('sidebar', open));
    this.shell.appendChild(this.seam.root);
    const center = q(this.shell, '.ft-center');
    center.appendChild(this.chat.root);
    this.scheduledView = new ScheduledView(this.state, { openChat: (id) => void this.openChat(id) });
    this.pages.set('scheduled', this.scheduledView.root);
    center.appendChild(this.scheduledView.root);
    this.background = new BackgroundPanel(this.state, { openChat: (id) => void this.openChat(id) });
    (document.getElementById('overlay-root') as HTMLElement).appendChild(this.background.root);
    this.state.on('running', () => this.paintBadge());
    this.find = new FindBar(() => {
      if (this.state.view === 'chat') return { root: q(this.chat.root, '.ft-thread'), scroller: q(this.chat.root, '.ft-chat-scroll') };
      const page = this.pages.get(this.state.view);
      return page ? { root: page, scroller: page } : null;
    });
    (document.getElementById('overlay-root') as HTMLElement).appendChild(this.find.root);
    this.state.on('view', () => this.find.close());
    this.engineNote = new EngineNote(this.state);
    this.state.on('active', () => this.find.close());
    this.pages.set('customize', this.customizeView.root);
    center.appendChild(this.customizeView.root);
    this.pages.set('projects', this.projectsView.root);
    center.appendChild(this.projectsView.root);
    this.pages.set('artifacts', this.gallery.root);
    center.appendChild(this.gallery.root);
    q(this.shell, '.ft-body').appendChild(this.artifact.root);
    q(this.shell, '.ft-body').appendChild(this.filesPane.root);
    q(this.shell, '.ft-body').appendChild(this.browserPane.root);
    this.appsPane = new AppsPane(() => this.closeSide());
    q(this.shell, '.ft-body').appendChild(this.appsPane.root);
    q(this.shell, '.ft-body').appendChild(panel.root);
    q(this.shell, '.ft-main').appendChild(this.dock.root);
    host.appendChild(this.shell);
    new WeatherLayer(this.chat.root, this.composer.root);
    this.picker = new WeatherPicker(() => this.choosePlace());
    bindWeatherButton(q(this.shell, '.ft-weather-toggle'), this.picker);
    keepSky();
    (document.getElementById('overlay-root') as HTMLElement).appendChild(this.palette.root);

    q(this.shell, '.ft-panel-toggle').addEventListener('click', () => this.toggle('panel'));
    q(this.shell, '.ft-files-toggle').addEventListener('click', () => this.toggleFiles());
    q(this.shell, '.ft-browser-toggle').addEventListener('click', () => this.toggleBrowser());
    q(this.shell, '.ft-apps-toggle').addEventListener('click', () => {
      if (this.side() === 'apps') { this.closeSide(); return; }
      if (this.state.view !== 'chat') this.setView('chat');
      this.setSide('apps');
      void this.appsPane.show();
    });
    q(this.shell, '.ft-term-toggle').addEventListener('click', () => this.toggle('term'));
    q(this.shell, '.ft-settings-open').addEventListener('click', () => this.openSettings());
    q(this.shell, '.ft-bg-toggle').addEventListener('click', (e) => this.background.toggle(e.currentTarget as HTMLElement));
    q(this.shell, '.ft-title-btn').addEventListener('click', (e) => this.titleMenu(e.currentTarget as HTMLElement));
    q(this.shell, '.ft-crumb').addEventListener('click', () => {
      const pid = this.state.activeId ? this.state.conversations.get(this.state.activeId)?.project_id : null;
      if (pid) this.openProject(pid);
    });
    this.state.on('projects', () => this.renderTitle());
    this.menus = mountMenus(q(this.shell, '.ft-menubar'), {
      state: this.state,
      newChat: () => this.newChat(),
      newIncognito: () => void run<Conversation>('conversation.create', { incognito: true }).then((c) => {
        this.state.conversations.set(c.id, c);
        this.state.emit('conversations');
        return this.openChat(c.id);
      }).catch((err) => this.composer.showError(err instanceof Error ? err.message : String(err))),
      newProject: () => { this.setView('projects'); this.projectsView.showList(); q(this.projectsView.root, '.ft-proj-new').click(); },
      newTask: () => { this.setView('scheduled'); this.scheduledView.showList(); q(this.scheduledView.root, '.ft-sch-new').click(); },
      setView: (v) => this.setView(v),
      openSettings: (s) => this.openSettings(s),
      layout: (w) => this.layout(w),
      toggle: (w) => this.toggle(w),
      side: () => this.side(),
      toggleFiles: () => this.toggleFiles(),
      toggleBrowser: () => this.toggleBrowser(),
      toggleBackground: () => this.background.toggle(q(this.shell, '.ft-bg-toggle')),
      backgroundOpen: () => this.background.open,
      togglePalette: () => { if (this.palette.isOpen) this.palette.close(); else this.palette.open(); },
      findOpen: () => this.find.isOpen,
      openFind: () => this.find.open(),
      addFiles: () => this.composer.openFilePicker(),
      compact: () => this.compactNow(),
      shortcuts: () => this.shortcuts(),
      openDemo: (id) => void this.openDemo(id),
      agentTab: (kind, install) => this.agentTab(kind as ProgramKind, install),
      chatTab: (action) => this.tabs.run(action),
      titlebar: () => captions.sync(true),
      pickWeather: (choice) => this.pickWeather(choice),
      openWeather: () => this.picker.open(q(this.shell, '.ft-weather-toggle')),
    });
    const captions = new CaptionButtons(q(this.shell, '.ft-topbar'), [q(this.shell, '.ft-topbar'), q(this.sidebar.root, '.ft-side-head')]);
    this.tabs = new ChatTabs(this.state, { openChat: (id) => void this.openListed(id).catch(() => undefined), newChat: () => this.newChat(),
      forget: (id) => void run('conversation.delete', { id }).catch(() => undefined) });
    q(this.shell, '.ft-tabs-slot').replaceWith(this.tabs.root);
    (window as unknown as { __formatQuickEntry?: () => void }).__formatQuickEntry = () => { this.tabs.run('new'); this.composer.focus(); };
    document.addEventListener('keydown', (e) => this.keys(e));
    interceptDownloads();
    takeSharedFiles((files) => { if (this.state.view !== 'chat') this.setView('chat'); this.composer.addFiles(files); this.composer.focus(); });
    this.state.on('active', () => this.renderTitle());
    this.state.on('conversations', () => this.renderTitle());
    this.sidebar.setTerminalOpen(html.dataset.ftTerm === 'open');
    this.syncToggles();
    if (html.dataset.ftTerm === 'open') void this.dock.ensure();
    window.matchMedia('(max-width: 760px)').addEventListener('change', (e) => {
      if (e.matches && html.dataset.ftSidebar === 'open') html.dataset.ftSidebar = 'rail';
    });
  }

  async load(): Promise<void> {
    const [list, settings, info, account, keys, voice, found] = await Promise.all([
      run<{ conversations: Conversation[] }>('conversation.list'),
      run<Settings>('settings.get'),
      run<InfoLike>('app.info'),
      run<Account>('account.get'),
      run<Record<string, KeyStatus>>('keys.status'),
      fetch('/api/voice').then((r) => r.json()).catch(() => ({ engines: undefined })),
      run<{ demos: DemoDef[] }>('demo.list').catch(() => ({ demos: [] as DemoDef[] })),
    ]);
    this.menus.setDemos(found.demos);
    const projects = await run<{ projects: ProjectSummary[] }>('project.list').catch(() => ({ projects: [] as ProjectSummary[] }));
    projects.projects.forEach((p) => this.state.projects.set(p.id, p));
    this.state.emit('projects');
    const skills = await run<{ skills: SkillSummary[] }>('skill.list').catch(() => ({ skills: [] as SkillSummary[] }));
    this.state.skills = skills.skills;
    this.state.emit('skills');
    const conns = await run<{ connectors: ConnectorInfo[] }>('connector.list').catch(() => ({ connectors: [] as ConnectorInfo[] }));
    this.state.connectors = conns.connectors;
    this.state.emit('connectors');
    const plugs = await run<{ plugins: PluginSummary[] }>('plugin.list').catch(() => ({ plugins: [] as PluginSummary[] }));
    this.state.plugins = plugs.plugins;
    this.state.emit('plugins');
    const markets = await run<{ marketplaces: MarketplaceInfo[] }>('marketplace.list').catch(() => ({ marketplaces: [] as MarketplaceInfo[] }));
    this.state.marketplaces = markets.marketplaces;
    this.state.emit('marketplaces');
    void this.memoryPanel.refresh();
    list.conversations.forEach((c) => {
      this.state.conversations.set(c.id, c);
      if (c.activity) this.state.running.add(c.id);
      if (c.activity === 'waiting') this.state.waiting.set(c.id, new Set(['*']));
    });
    this.state.settings = settings;
    this.state.account = account;
    this.state.keys = keys;
    this.state.anthropicKey = !!keys.anthropic?.set;
    this.sidebar.setKey(this.state.anthropicKey);
    this.sidebar.setAccount(account);
    this.settingsView.fill(info, voice.engines);
    setDesktop(!!info.desktop);
    void announceEntry(() => this.settingsView.fillEntry({ outcome: 'off', appimage: true, enabled: false, path: '' })).then((found) => this.settingsView.fillEntry(found));
    await this.loadModels();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.loadModels().catch(() => undefined); });
    void this.gallery.refresh();
    this.state.emit('conversations');
    this.tabs.restore();
    this.state.emit('account');
    this.state.emit('keys');
    this.state.emit('view');
    this.stream.on((e) => this.onEvent(e));
    this.stream.onState((s) => { if (s === 'open') void this.agentConsent.refresh(); });
    const off = this.stream.onState((s) => {
      if (s !== 'open') return;
      off();
      void run<{ conversations: Conversation[] }>('conversation.list').then((fresh) => {
        const missing = fresh.conversations.filter((c) => !this.state.conversations.has(c.id));
        if (!missing.length) return;
        missing.forEach((c) => this.state.conversations.set(c.id, c));
        this.state.emit('conversations');
      }).catch(() => undefined);
    });
    watchEngine(this.stream, (down) => {
      this.composer.setOffline(down ? NOT_ANSWERING : '');
      this.engineNote.set(down);
      if (down) return;
      void run<{ conversations: Conversation[] }>('conversation.list').then((fresh) => {
        const live = new Set(fresh.conversations.filter((c) => c.activity).map((c) => c.id));
        const active = this.state.activeId;
        const stale = !!active && this.state.running.has(active) && !live.has(active);
        [...this.state.running].filter((id) => !live.has(id)).forEach((id) => this.setRunning(id, false));
        [...this.state.waiting.keys()].filter((id) => !live.has(id)).forEach((id) => this.setWaiting(id, null, false));
        if (stale && active && this.state.view === 'chat') void this.openChat(active).catch(() => undefined);
      }).catch(() => undefined);
    });
    this.stream.start();
  }

  private async loadModels(fresh = false): Promise<void> {
    const models = await run<{ models: Model[]; efforts: string[]; source: string; error: string | null; checkedAt: number | null }>('models.list', fresh ? { fresh } : {});
    this.state.modelsAt = models.checkedAt;
    this.state.models = models.models;
    this.state.efforts = models.efforts;
    this.state.modelSource = models.source;
    this.state.modelError = models.error;
    this.state.emit('settings');
  }

  private updateContext(): void {
    const last = [...this.state.messages].reverse().find((m) => m.role === 'assistant' && m.meta?.usage);
    const u = (last?.meta?.usage ?? {}) as Record<string, number | null>;
    const used = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens'].reduce((a, k) => a + (Number(u[k]) || 0), 0);
    const windowSize = last?.meta?.contextWindow ?? this.state.models.find((m) => m.id === (last?.meta?.model ?? this.state.settings.model))?.contextWindow ?? 0;
    if (!used || !windowSize) { this.composer.setContext('', '', false); return; }
    const pct = Math.max(1, Math.round((100 * used) / windowSize));
    this.composer.setContext(`${pct}% context`, `${used.toLocaleString()} of ${windowSize.toLocaleString()} tokens used by the last turn`, pct >= 80);
  }

  private shortcuts(): void {
    let sheet = document.getElementById('ft-shortcuts');
    if (!sheet) {
      const key = (id: string): string => this.menus.keyLabel(id);
      const rows: Array<[string, string]> = [['New chat', key('new-chat')], ['Command palette and search', key('palette')], ['Sidebar open or rail', key('toggle-sidebar')], ['Terminal', key('toggle-terminal')], ['Outputs', key('toggle-outputs')], ['Add files', key('add-files')], ['Find in page', key('find')], ['Keyboard shortcuts', key('shortcuts')], ['Home', key('home')], ['Settings', key('settings')], ['Zoom in', key('zoom-in')], ['Zoom out', key('zoom-out')], ['Actual size', key('zoom-reset')], ['Send', formatKeys('Enter')], ['New line', formatKeys('Shift+Enter')], ['Close a menu or dialog', formatKeys('Escape')]];
      sheet = el(`<div class="ft-sheet-scrim" id="ft-shortcuts" hidden><div class="ft-sheet" role="dialog" aria-label="Keyboard shortcuts"><h2>Keyboard shortcuts</h2><dl>${rows.map(([a, k]) => `<dt>${a}</dt><dd>${k}</dd>`).join('')}</dl></div></div>`);
      sheet.addEventListener('pointerdown', (e) => { if (e.target === sheet) sheet!.hidden = true; });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet && !sheet.hidden) sheet.hidden = true; });
      (document.getElementById('overlay-root') as HTMLElement).appendChild(sheet);
    }
    sheet.hidden = !sheet.hidden;
  }

  openSettings(section?: keyof typeof SETTINGS): void {
    closeMenus();
    this.prefs.show(section ? SETTINGS[section] : undefined);
    this.settingsView.shown();
  }

  private pickWeather(choice: Choice): void {
    setChoice(choice);
    if (choice === 'local') void placeKnown().then((known) => { if (!known && readChoice() === 'local') this.choosePlace(); });
  }

  private choosePlace(): void {
    this.openSettings('appearance');
    this.settingsView.weather.focusPlace();
  }

  private refreshOutputs(): void {
    const cid = this.state.activeId;
    const seq = ++this.outputsSeq;
    if (!cid) { this.panel.setTasks([]); this.panel.setOutputs([], null, { uploads: 0, web_search: 0, web_fetch: 0, bash: 0, files: 0 }); return; }
    void Promise.all([run<{ tasks: TaskItem[] }>('tasks.get', { conversationId: cid }), run<{ files: OutputFile[]; zip: string | null; used: Used }>('outputs.list', { conversationId: cid })])
      .then(([t, o]) => {
        if (seq !== this.outputsSeq || cid !== this.state.activeId) return;
        this.panel.setTasks(t.tasks);
        this.panel.setOutputs(o.files, o.zip, o.used);
      }).catch(() => undefined);
  }

  private compactNow(): void {
    if (!this.state.activeId) { this.composer.showError('Open a chat to summarize it'); return; }
    run('chat.compact', { conversationId: this.state.activeId }).catch((err) => this.composer.showError(err instanceof Error ? err.message : String(err)));
  }

  private paintBadge(): void {
    const n = new Set([...this.state.running, ...this.state.waiting.keys()]).size;
    const btn = q(this.shell, '.ft-bg-toggle');
    setText(q(btn, '.ft-bg-badge'), n ? String(n) : '');
    setAttr(btn, 'data-state', this.state.waiting.size ? 'waiting' : n ? 'running' : null);
  }

  private setRunning(conversationId: string, on: boolean): void {
    if (this.state.running.has(conversationId) === on) return;
    if (on) this.state.running.add(conversationId);
    else this.state.running.delete(conversationId);
    this.state.emit('running');
  }

  private setWaiting(conversationId: string, toolUseId: string | null, on: boolean): void {
    const set = this.state.waiting.get(conversationId);
    const before = set?.size ?? 0;
    if (on && toolUseId) {
      if (set) set.add(toolUseId);
      else this.state.waiting.set(conversationId, new Set([toolUseId]));
    } else if (set) {
      if (toolUseId) { set.delete(toolUseId); set.delete('*'); } else set.clear();
      if (!set.size) this.state.waiting.delete(conversationId);
    }
    if ((this.state.waiting.get(conversationId)?.size ?? 0) !== before) this.state.emit('running');
  }

  private onEvent(e: EngineEvent): void {
    this.mood.heard(e);
    if (e.type === 'conversation.created' || e.type === 'conversation.updated') {
      const c = e.conversation as Conversation;
      this.state.conversations.set(c.id, c);
      if (e.type === 'conversation.created' && this.claimNext) {
        this.claimNext = false;
        this.state.activeId = c.id;
        this.state.messages = [];
        this.setView('chat');
        this.state.emit('active');
        this.setDraftProject(null);
      }
      this.state.emit('conversations');
    } else if (e.type === 'project.changed') {
      const p = e.project as ProjectSummary;
      if (p?.id) { this.state.projects.set(p.id, p); this.state.emit('projects'); }
    } else if (e.type === 'skills.changed') {
      this.state.skills = e.skills as SkillSummary[];
      this.state.emit('skills');
    } else if (e.type === 'connectors.changed') {
      this.state.connectors = e.connectors as ConnectorInfo[];
      this.state.emit('connectors');
    } else if (e.type === 'plugins.changed') {
      this.state.plugins = e.plugins as PluginSummary[];
      this.state.emit('plugins');
    } else if (e.type === 'marketplaces.changed') {
      this.state.marketplaces = e.marketplaces as MarketplaceInfo[];
      this.state.emit('marketplaces');
    } else if (e.type === 'browser.frame') {
      this.browserPane.update(e as unknown as BrowserStatus);
    } else if (e.type === 'memory.changed') {
      this.state.emit('memory');
    } else if (e.type === 'project.deleted') {
      this.state.projects.delete(e.id as string);
      if (this.state.draftProject === e.id) this.setDraftProject(null);
      this.state.emit('projects');
    } else if (e.type === 'conversation.deleted') {
      this.state.conversations.delete(e.id as string);
      if (this.state.activeId === e.id) this.newChat();
      void this.gallery.refresh();
      this.state.emit('conversations');
    } else if (e.type === 'message.added') {
      const m = e.message as Message;
      const c = this.state.conversations.get(m.conversation_id);
      if (c) { c.updated = m.created; this.state.emit('conversations'); }
      if (m.role === 'assistant' && m.meta?.status === 'streaming') this.setRunning(m.conversation_id, true);
      if (m.conversation_id === this.state.activeId && !this.state.messages.some((x) => x.id === m.id)) {
        this.state.messages.push(m);
        this.state.emit('messages');
      }
    } else if (e.type === 'message.block') {
      if (e.conversationId === this.state.activeId) this.chat.applyBlock(e.id as string, e.index as number, e.block as ContentBlock, e.parent as string | undefined);
    } else if (e.type === 'message.tool') {
      this.setWaiting(e.conversationId as string, e.toolUseId as string, e.status === 'waiting' || e.status === 'asking');
      if (e.conversationId === this.state.activeId) this.chat.toolStatus(e.id as string, e.toolUseId as string, e.status as string);
    } else if (e.type === 'files.changed') {
      if (e.conversationId === this.filesPane.conversationId) void this.filesPane.refresh().catch(() => undefined);
    } else if (e.type === 'tool.output') {
      if (e.conversationId === this.state.activeId) this.chat.toolOutput(e.id as string, e.toolUseId as string, e.text as string);
    } else if (e.type === 'message.artifact') {
      if (e.conversationId === this.state.activeId) this.chat.artifactPublished(e.id as string, e.toolUseId as string, e.artifact as ArtifactRef);
    } else if (e.type === 'artifact.changed') {
      this.artifact.changed(e.artifact as ArtifactSummary, e.version as number);
      void this.gallery.refresh();
    } else if (e.type === 'artifact.deleted') {
      if (this.artifact.artifactId === e.id) this.closeArtifact();
      void this.gallery.refresh();
    } else if (e.type === 'tasks.changed') {
      if (e.conversationId === this.state.activeId) this.panel.setTasks(e.tasks as TaskItem[]);
    } else if (e.type === 'outputs.changed') {
      if (e.conversationId === this.state.activeId) this.refreshOutputs();
      if (e.conversationId === this.filesPane.conversationId) void this.filesPane.refresh().catch(() => undefined);
    } else if (e.type === 'message.delta') {
      if (e.conversationId === this.state.activeId) this.chat.applyDelta(e.id as string, e.index as number, e.kind as string, e.text as string);
    } else if (e.type === 'message.citation') {
      if (e.conversationId === this.state.activeId) this.chat.applyCitation(e.id as string, e.index as number, e.citation as Citation);
    } else if (e.type === 'message.completed') {
      const m = e.message as Message;
      if (m.conversation_id === this.state.activeId) this.composer.voice.replied(m);
      const more = !!m.meta?.compactNext;
      this.scheduledView.conversationChanged(m.conversation_id);
      this.setWaiting(m.conversation_id, null, false);
      if (!more) this.setRunning(m.conversation_id, false);
      if (m.conversation_id === this.state.activeId) {
        const i = this.state.messages.findIndex((x) => x.id === m.id);
        if (i >= 0) this.state.messages[i] = m;
        this.chat.complete(m);
        this.updateContext();
        this.refreshOutputs();
        const next = more ? undefined : this.composer.nextQueued();
        if (next) void this.send(next.text, next.files, next.comments);
      }
    } else if (e.type === 'message.deleted') {
      if (e.conversationId === this.state.activeId) {
        this.state.messages = this.state.messages.filter((x) => x.id !== e.id);
        this.state.emit('messages');
      }
    } else if (e.type === 'conversation.path') {
      if (e.conversationId === this.state.activeId) {
        this.state.messages = e.messages as Message[];
        this.state.emit('messages');
      }
    } else if (e.type === 'schedule.changed') {
      this.scheduledView.changed(e.schedule as ScheduleSummary);
    } else if (e.type === 'schedule.deleted') {
      this.scheduledView.deleted(e.id as string);
    } else if (e.type === 'terminal.opened') {
      const t = e.terminal as { id: string; title: string; kind?: string };
      if (t.kind === 'agent') this.dock.adopt(t);
    } else if (e.type === 'devices.changed') {
      void this.settingsView.refreshDevices();
    } else if (e.type === 'agents.consent') {
      this.agentConsent.asked(e.request as ConsentRequest);
      this.settingsView.fillOutside();
    } else if (e.type === 'agents.consent.done') {
      this.agentConsent.done(String(e.id ?? ''));
    } else if (e.type === 'settings.changed') {
      if (this.state.settings.chatEngine !== (e.settings as Settings).chatEngine) void this.loadModels().catch(() => undefined);
      this.state.settings = e.settings as Settings;
      this.state.emit('settings');
    } else if (e.type === 'weather.changed') {
      void askAgain();
    } else if (e.type === 'account.changed') {
      this.state.account = e.account as Account;
      this.sidebar.setAccount(this.state.account);
      this.state.emit('account');
    } else if (e.type === 'keys.changed') {
      this.state.keys = e.keys as Record<string, KeyStatus>;
      this.state.anthropicKey = !!this.state.keys.anthropic?.set;
      this.sidebar.setKey(this.state.anthropicKey);
      this.state.emit('keys');
      void fetch('/api/voice').then((r) => r.json()).then((v) => this.settingsView.fillVoice(v.engines)).catch(() => undefined);
      void this.loadModels();
    }
  }

  private layout(which: Layout): string {
    const html = document.documentElement;
    return which === 'sidebar' ? html.dataset.ftSidebar ?? 'open' : which === 'panel' ? html.dataset.ftPanel ?? 'closed' : html.dataset.ftTerm ?? 'closed';
  }

  toggle(which: Layout, force?: boolean): void {
    const html = document.documentElement;
    const cur = this.layout(which);
    const openWord = 'open';
    const closedWord = which === 'sidebar' ? 'rail' : 'closed';
    const next = force === undefined ? (cur === openWord ? closedWord : openWord) : force ? openWord : closedWord;
    if (next === cur) return;
    const key = which === 'sidebar' ? 'ftSidebar' : which === 'panel' ? 'ftPanel' : 'ftTerm';
    html.dataset[key] = next;
    writePref(PREF[which], next);
    if (which === 'term') {
      this.sidebar.setTerminalOpen(next === 'open');
      const first = this.firstTab;
      this.firstTab = undefined;
      if (next === 'open') void this.dock.ensure(first);
      else this.composer.focus();
    }
    this.syncToggles();
  }

  agentTab(kind: ProgramKind, install: boolean): void {
    if (this.layout('term') === 'open') void (install ? this.dock.install(kind) : this.dock.program(kind));
    else {
      this.firstTab = { kind, install };
      this.toggle('term', true);
    }
  }

  private syncToggles(): void {
    this.seam.sync();
    setAttr(q(this.shell, '.ft-panel-toggle'), 'aria-pressed', String(this.layout('panel') === 'open'));
    setAttr(q(this.shell, '.ft-term-toggle'), 'aria-pressed', String(this.layout('term') === 'open'));
  }

  private openArtifact(id: string, version?: number): void {
    void this.artifact.show(id, version).then((ok) => {
      if (ok) this.setSide('artifact');
    }).catch((err) => this.composer.showError(err instanceof Error ? err.message : String(err)));
  }

  private closeArtifact(): void {
    if (this.side() === 'artifact') this.setSide(null);
    this.artifact.reset();
  }

  private side(): string | null {
    return document.documentElement.dataset.ftSide ?? null;
  }

  private setSide(which: 'artifact' | 'files' | 'browser' | 'apps' | null): void {
    const html = document.documentElement;
    if ((html.dataset.ftSide ?? null) === which) return;
    if (which) html.dataset.ftSide = which;
    else delete html.dataset.ftSide;
    if (which !== 'artifact' && this.artifact.artifactId) this.artifact.reset();
    if (which !== 'files') this.filesPane.pause();
    if (which !== 'browser') this.browserPane.hide();
    if (which !== 'apps') this.appsPane.hide();
    setAttr(q(this.shell, '.ft-apps-toggle'), 'aria-pressed', String(which === 'apps'));
    setAttr(q(this.shell, '.ft-files-toggle'), 'aria-pressed', String(which === 'files'));
    setAttr(q(this.shell, '.ft-browser-toggle'), 'aria-pressed', String(which === 'browser'));
  }

  private toggleBrowser(): void {
    if (this.side() === 'browser') { this.closeSide(); return; }
    if (this.state.view !== 'chat') this.setView('chat');
    this.setSide('browser');
    void this.browserPane.show();
  }

  private closeSide(): void {
    if (this.side() === 'artifact') this.closeArtifact();
    else this.setSide(null);
  }

  private openFiles(path?: string): void {
    if (path?.startsWith('artifact:')) { this.openArtifact(path.slice(9).split('#')[0]); return; }
    const cid = this.state.activeId;
    if (!cid) { this.composer.showError('Open a chat to see the files in its folder'); return; }
    void this.filesPane.show(cid, path).then((ok) => {
      if (ok && cid === this.state.activeId) this.setSide('files');
    }).catch((err) => this.composer.showError(err instanceof Error ? err.message : String(err)));
  }

  private toggleFiles(): void {
    if (this.side() === 'files') this.closeSide();
    else this.openFiles();
  }

  private async openFromGallery(a: ArtifactSummary): Promise<void> {
    if (this.state.activeId !== a.conversationId) await this.openChat(a.conversationId);
    else this.setView('chat');
    this.openArtifact(a.id);
  }

  setView(view: View): void {
    closeMenus();
    if (this.layout('sidebar') === 'open' && window.matchMedia('(max-width: 760px)').matches) document.documentElement.dataset.ftSidebar = 'rail';
    if (view !== 'chat' && this.side()) this.closeSide();
    if (view === 'artifacts') void this.gallery.refresh();
    if (view === 'scheduled') this.scheduledView.shown();
    if (view === 'customize') {
      void run<{ skills: SkillSummary[] }>('skill.list').then((s) => {
        if (JSON.stringify(s.skills) === JSON.stringify(this.state.skills)) return;
        this.state.skills = s.skills;
        this.state.emit('skills');
      }).catch(() => undefined);
    }
    this.state.view = view;
    this.chat.root.hidden = view !== 'chat';
    for (const [v, p] of this.pages) if (p.hidden === (v === view)) p.hidden = v !== view;
    this.state.emit('view');
    this.renderTitle();
    if (view === 'chat') this.composer.focus();
  }

  newChat(): void {
    this.setDraftProject(null);
    this.state.activeId = null;
    this.state.messages = [];
    this.setView('chat');
    this.state.emit('active');
  }

  private setDraftProject(pid: string | null): void {
    this.state.draftProject = pid && this.state.projects.has(pid) ? pid : null;
    this.chat.setDraftProject(this.state.draftProject ? this.state.projects.get(this.state.draftProject)?.name ?? null : null);
    this.renderTitle();
  }

  private openProject(pid: string): void {
    this.setView('projects');
    void this.projectsView.open(pid).catch((err) => this.projectsView.say(err));
  }

  async openChat(id: string, loaded?: Conversation & { messages: Message[] }): Promise<void> {
    if (this.state.view === 'chat' && this.state.activeId !== id) {
      this.chat.prepareOpen();
      this.renderTitle(id);
    }
    let conv: Conversation & { messages: Message[] };
    try {
      conv = loaded ?? await run<Conversation & { messages: Message[] }>('conversation.get', { id });
    } catch (err) {
      this.state.emit('active');
      throw err;
    }
    this.state.activeId = id;
    this.state.messages = conv.messages;
    const last = conv.messages[conv.messages.length - 1];
    this.setRunning(id, !!last && last.role === 'assistant' && last.meta?.status === 'streaming');
    this.state.draftProject = null;
    this.chat.setDraftProject(null);
    this.setView('chat');
    this.state.emit('active');
  }

  private listedSeq = 0;

  private async openListed(id: string): Promise<void> {
    const seq = ++this.listedSeq;
    if (!this.state.conversations.get(id)?.demo || window.matchMedia('(max-width: 760px)').matches) {
      if (this.side() === 'artifact' && !this.artifact.artifactId) this.setSide(null);
      return this.openChat(id);
    }
    if (this.state.view === 'chat') {
      if (this.state.activeId !== id) {
        this.chat.prepareOpen();
        this.renderTitle(id);
      }
      this.setSide('artifact');
    }
    const conv = await run<Conversation & { messages: Message[] }>('conversation.get', { id }).catch(() => undefined);
    const page = conv ? demoPage(conv.messages) : null;
    const ready = !!page && (this.artifact.artifactId === page || await this.artifact.show(page).catch(() => false));
    if (seq !== this.listedSeq) return;
    if (!ready && this.side() === 'artifact' && !this.artifact.artifactId) this.setSide(null);
    await this.openChat(id, conv);
    if (ready && this.state.activeId === id) this.setSide('artifact');
  }

  private demoOpening = false;

  private async openDemo(id: string): Promise<void> {
    if (this.demoOpening) return;
    this.demoOpening = true;
    try {
      const c = await demoConversation(id, this.state.conversations.values());
      if (!this.state.conversations.has(c.id)) {
        this.state.conversations.set(c.id, c);
        this.state.emit('conversations');
      }
      await this.openListed(c.id);
    } catch (err) {
      this.composer.showError(err instanceof Error ? err.message : String(err));
    } finally {
      this.demoOpening = false;
    }
  }

  private claimNext = false;

  private async send(text: string, files: FileInfo[] = [], comments: FileComment[] = []): Promise<boolean> {
    const id = this.state.activeId;
    if (!id) this.claimNext = true;
    try {
      const project = !id && this.state.draftProject ? { projectId: this.state.draftProject } : {};
      const off = id ? [] : this.composer.takeDraftConnectorsOff();
      await run('chat.send', { text, conversationId: id ?? undefined, attachments: files.map((f) => f.id), ...(comments.length ? { comments } : {}), ...project, ...(off.length ? { connectorsOff: off } : {}),
        ...(this.composer.researchOn ? { research: true } : {}), ...(this.composer.outputKind ? { output: this.composer.outputKind } : {}) });
      if (this.composer.outputKind) this.composer.setOutput(null);
      return true;
    } catch (err) {
      this.claimNext = false;
      this.composer.showError(err instanceof Error ? err.message : String(err));
      return false;
    }
  }

  private renderTitle(opening?: string): void {
    const id = opening ?? this.state.activeId;
    const c = id ? this.state.conversations.get(id) : null;
    const pageTitle: Record<View, string> = { chat: c?.title ?? 'New chat', projects: 'Projects', artifacts: 'Artifacts', scheduled: 'Scheduled', customize: 'Customize' };
    setText(this.title, pageTitle[this.state.view]);
    const tag = q(this.shell, '.ft-title-demo');
    const demo = this.state.view === 'chat' && !!c?.demo;
    if (tag.hidden === demo) tag.hidden = !demo;
    document.title = this.state.view === 'chat' && c ? `${c.title} · FormAT` : 'FormAT';
    const pid = this.state.view === 'chat' ? (c ? c.project_id : this.state.draftProject) : null;
    const project = pid ? this.state.projects.get(pid) : undefined;
    const crumb = q(this.shell, '.ft-crumb');
    setText(crumb, project?.name ?? '');
    const show = !!project;
    if (crumb.hidden === show) crumb.hidden = !show;
    const sep = q(this.shell, '.ft-crumb-sep');
    if (sep.hidden === show) sep.hidden = !show;
  }

  private titleMenu(anchor: HTMLElement): void {
    const id = this.state.activeId;
    const c = id ? this.state.conversations.get(id) : null;
    if (!id || !c || this.state.view !== 'chat') return;
    openMenu(anchor, [
      { label: c.pinned ? 'Unpin' : 'Pin', icon: 'pin', action: () => void run('conversation.pin', { id, pinned: !c.pinned }) },
      { label: 'Rename', icon: 'pencil', action: () => { if (this.layout('sidebar') === 'rail') this.toggle('sidebar', true); this.sidebar.rename(id); } },
      {
        label: 'Move to project', icon: 'projects', submenu: () => {
          const all = [...this.state.projects.values()].sort((a, b) => a.name.localeCompare(b.name));
          const move = (projectId: string | null) => void run('conversation.move', { id, ...(projectId ? { projectId } : {}) }).catch((err) => this.composer.showError(err instanceof Error ? err.message : String(err)));
          return [
            ...(all.length ? all.map((p) => ({ label: p.name, checked: c.project_id === p.id, action: () => move(p.id) })) : [{ note: 'No projects yet' }]),
            { divider: true },
            ...(c.project_id ? [{ label: 'Take out of the project', action: () => move(null) }] : []),
            { label: 'New project', icon: 'plus' as const, action: () => this.setView('projects') },
          ];
        },
      },
      ...(c.incognito ? [{ note: 'Incognito: not in your history, not searched, no memory. Deleted when its tab closes.' }] : [
        { label: 'Memory in this chat', icon: 'file' as const, checked: !c.memory_off && this.state.settings?.memory !== false,
          action: () => void run('conversation.memory', { id, on: !!c.memory_off }).catch((err) => this.composer.showError(err instanceof Error ? err.message : String(err))) },
      ]),
      { divider: true },
      { label: 'Delete', icon: 'trash', action: () => void deleteChat(c) },
    ], 'down');
  }

  private keys(e: KeyboardEvent): void {
    if (!e.defaultPrevented && scaleChord(e)) {
      e.preventDefault();
      return;
    }
    if (!e.defaultPrevented && this.tabs.key(e)) {
      e.preventDefault();
      return;
    }
    this.menus.key(e);
  }
}
