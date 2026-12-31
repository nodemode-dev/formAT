export interface Conversation {
  id: string;
  title: string;
  project_id: string | null;
  pinned: boolean;
  allow_all?: boolean;
  connectors_off?: string[];
  model: string | null;
  created: number;
  updated: number;
  activity?: 'running' | 'waiting' | null;
  demo?: string | null;
  memory_off?: boolean;
  incognito?: boolean;
}

export interface ContentBlock {
  type: string;
  text?: string;
  thinking?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: unknown;
  is_error?: boolean;
  status?: string | null;
  results?: Array<{ title?: string; url?: string; page_age?: string | null }>;
  url?: string;
  title?: string;
  artifact?: ArtifactRef;
  server?: string;
  server_name?: string;
  citations?: Citation[];
}

export interface Citation {
  type?: string;
  url?: string;
  title?: string | null;
  source?: string;
  cited_text?: string;
  document_title?: string | null;
  document_index?: number;
  start_page_number?: number;
  end_page_number?: number;
}

export interface ArtifactRef { id: string; version: number; title: string; kind?: string }

export interface FileComment { path: string; quote: string; note: string }

export interface WorkFile { path: string; name: string; size: number; modified: number; kind: string; url: string }

export interface ArtifactSummary {
  id: string;
  conversationId: string;
  title: string;
  kind: string;
  created: number;
  updated: number;
  versions: number;
  latest: number;
  chatTitle?: string;
}

export interface FileInfo {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: string;
  entries?: number;
}

export interface MessageMeta {
  status?: 'streaming' | 'done' | 'stopped' | 'error';
  error?: string;
  model?: string;
  stopReason?: string;
  files?: FileInfo[];
  usage?: Record<string, number>;
  contextWindow?: number;
  via?: string;
  compaction?: boolean;
  compactNext?: boolean;
  tools?: Record<string, { status: string }>;
  answers?: Record<string, string[]>;
  agents?: Record<string, { model: string; title?: string; blocks: ContentBlock[] }>;
  artifacts?: Record<string, ArtifactRef>;
  comments?: FileComment[];
  demo?: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  parent_id: string | null;
  role: 'user' | 'assistant';
  content: ContentBlock[];
  created: number;
  meta: MessageMeta;
  branch?: { index: number; count: number; ids: string[] };
}

export interface Model {
  id: string;
  name: string;
  displayName?: string;
  provider: string;
  providerName?: string;
  description: string;
  efforts: string[];
  maxTokens?: number | null;
  contextWindow?: number | null;
  released?: string | null;
  deprecated?: boolean;
  line?: string | null;
  effortNotes?: Record<string, string>;
  defaultEffort?: string | null;
  isDefault?: boolean;
}

export type Engine = 'claude-code' | 'codex' | 'antigravity';
export type ChatEngine = 'auto' | 'api' | Engine;
export const ENGINE_NAMES: Record<Engine, string> = { 'claude-code': 'Claude Code', codex: 'Codex', antigravity: 'Antigravity' };
export const EFFORT_LABEL: Record<string, string> = { none: 'None', minimal: 'Minimal', low: 'Low', medium: 'Medium', high: 'High', xhigh: 'Extra', max: 'Max', ultra: 'Ultra', persistent: 'Persistent' };
const EFFORT_ORDER = Object.keys(EFFORT_LABEL);

export function engineOf(modelId: string): 'codex' | 'antigravity' | null {
  const head = modelId.split('/', 1)[0];
  return modelId.includes('/') && (head === 'codex' || head === 'antigravity') ? head : null;
}

export const assistantName = (via?: string | null): string => via === 'codex' || via === 'antigravity' ? ENGINE_NAMES[via] : 'Claude';

export function nearestEffort(levels: string[], wanted: string): string {
  if (!levels.length) return '';
  if (levels.includes(wanted)) return wanted;
  const at = EFFORT_ORDER.indexOf(wanted);
  return [...levels].reverse().find((e) => EFFORT_ORDER.indexOf(e) < at) ?? levels[0];
}

export function modelName(id: string): string {
  if (engineOf(id)) return id.endsWith('/default') ? `${ENGINE_NAMES[engineOf(id) as Engine]} default` : id.slice(id.indexOf('/') + 1);
  const said = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(id);
  return said ? `${said[1][0].toUpperCase()}${said[1].slice(1)} ${said[2]}${said[3] ? `.${said[3]}` : ''}` : id;
}

export interface Account {
  displayName: string;
  computerName?: string;
  preferences: string;
  sendKey: 'enter' | 'modEnter';
  voiceLanguage: string;
  voiceEngine?: 'auto' | 'browser' | 'scribe' | 'local' | 'openai';
}

export interface VoiceEngines { scribe: boolean; local: boolean; openai: boolean; localModel?: string; scribeModel?: string; order?: string[] }

export interface KeyStatus {
  set: boolean;
  source: string | null;
  hint: string | null;
}

export interface Settings {
  model: string;
  effort: string;
  thinking: boolean;
  permissionMode: string;
  autoCompact?: boolean;
  compactAt?: number;
  webTools?: boolean;
  workspaceTools?: boolean;
  toolAllow?: string[];
  claudeCodeDomains?: string[];
  agentLimit?: number;
  agentModel?: string;
  artifactNetwork?: boolean;
  memory?: boolean;
  outsideAgents?: 'ask' | 'allowed' | 'blocked';
  sealBroken?: boolean;
  chatEngine?: ChatEngine;
}

export type View = 'chat' | 'projects' | 'artifacts' | 'scheduled' | 'customize';

type Topic = 'conversations' | 'active' | 'messages' | 'settings' | 'view' | 'account' | 'keys' | 'running' | 'models' | 'projects' | 'skills' | 'memory' | 'connectors' | 'plugins' | 'marketplaces';

export interface PluginSummary {
  name: string;
  description: string;
  version: string;
  author: string;
  enabled: boolean;
  skills: string[];
  connectors: Array<{ id: string; name: string }>;
  commands: number;
  commandSkills?: string[];
  servers?: Array<{ name: string; kind: 'url' | 'command'; target: string; connectorId: string; state: 'connected' | 'not_connected' | 'not_added' }>;
  agents?: string[];
  hooks?: boolean;
  origin?: { kind: 'upload' | 'marketplace' | 'created'; marketplace?: string; entry?: string; conversation?: string };
}

export interface MarketOffer {
  name: string;
  description: string;
  version: string;
  category: string;
  author: string;
  source: string;
  installed: boolean;
  installedVersion: string;
  taken: boolean;
  update: boolean;
  command?: string;
}

export interface MarketplaceInfo {
  name: string;
  source: string;
  kind: 'git' | 'path';
  sync: boolean;
  added: number;
  checked: number;
  error: string;
  description: string;
  private?: boolean;
  plugins: MarketOffer[];
}

export interface ConnectorInfo {
  id: string;
  name: string;
  kind: 'url' | 'command';
  url: string;
  command: string;
  hasToken: boolean;
  enabled: boolean;
  route: 'api' | 'local';
  status: string;
  error: string;
  headerNames?: string[];
  defaultPermission?: ToolPermission;
  auth?: 'none' | 'needed' | 'now';
  transport?: 'http' | 'sse';
  oauthClient?: '' | 'register' | 'own';
  signedIn?: boolean;
  tools: Array<{ name: string; description: string; enabled: boolean; permission?: ToolPermission }>;
}

export type ToolPermission = 'allow' | 'ask' | 'block';

export interface SkillSummary { name: string; description: string; enabled: boolean; files: number; size: number; modified: number; plugin?: string; source?: { marketplace?: string; official?: boolean } }

export interface ProjectSummary { id: string; name: string; description: string; instructions: string; created: number; updated: number; chats: number; files: number; settings?: { model?: string; effort?: string; memory?: boolean; connectorsOff?: string[]; citeCollection?: string } }

export interface ProjectDetail extends ProjectSummary {
  fileList: Array<FileInfo & { added: number }>;
  chatList: Array<{ id: string; title: string; pinned: boolean; updated: number }>;
}

export class AppState {
  conversations = new Map<string, Conversation>();
  activeId: string | null = null;
  messages: Message[] = [];
  models: Model[] = [];
  efforts: string[] = [];
  settings: Settings = { model: '', effort: 'medium', thinking: true, permissionMode: 'ask' };
  view: View = 'chat';
  anthropicKey = false;
  modelSource = 'fallback';
  modelError: string | null = null;
  modelsAt: number | null = null;
  account: Account = { displayName: '', preferences: '', sendKey: 'enter', voiceLanguage: 'en-US' };
  keys: Record<string, KeyStatus> = {};
  running = new Set<string>();
  waiting = new Map<string, Set<string>>();
  projects = new Map<string, ProjectSummary>();
  skills: SkillSummary[] = [];
  connectors: ConnectorInfo[] = [];
  plugins: PluginSummary[] = [];
  marketplaces: MarketplaceInfo[] = [];
  draftProject: string | null = null;
  private subs = new Map<Topic, Set<() => void>>();

  on(topic: Topic, fn: () => void): void {
    if (!this.subs.has(topic)) this.subs.set(topic, new Set());
    this.subs.get(topic)!.add(fn);
  }

  emit(topic: Topic): void {
    this.subs.get(topic)?.forEach((fn) => fn());
  }

  sortedConversations(): Conversation[] {
    return [...this.conversations.values()].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
  }

  model(): Model | undefined {
    const id = this.settings.model;
    return this.models.find((m) => m.id === id) ?? (id.endsWith('/default') ? this.models.find((m) => m.provider === engineOf(id) && m.isDefault) : undefined);
  }

  levels(): string[] {
    const model = this.model();
    return engineOf(this.settings.model) ? model?.efforts ?? [] : model?.efforts?.length ? model.efforts : this.efforts;
  }

  effort(): string {
    return nearestEffort(this.levels(), this.settings.effort);
  }

  assistant(): string {
    return assistantName(engineOf(this.settings.model));
  }

  route(): 'api' | Engine | '' {
    const engine = engineOf(this.settings.model);
    if (engine) return this.keys[engine]?.set ? engine : '';
    const cc = !!this.keys['claude-code']?.set, choice = this.settings.chatEngine ?? 'auto';
    if (choice === 'claude-code') return cc ? 'claude-code' : '';
    if (choice === 'api' || this.anthropicKey) return this.anthropicKey ? 'api' : '';
    return cc ? 'claude-code' : '';
  }
}
