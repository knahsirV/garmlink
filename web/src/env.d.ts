/// <reference types="svelte" />
/// <reference types="vite/client" />

// What claude.ai gives the page: its declared capabilities, reached through `claude.use`.
interface ClaudeMcp {
  callTool(server: string, tool: string, input: Record<string, unknown>, options?: { cache?: boolean }): Promise<{ payload: unknown }>;
}

interface ClaudeSample {
  json(prompt: string): Promise<unknown>;
}

// Carries plain-JSON state across the reload claude.ai does when a new version
// is published: `snapshot` names what to keep, `ready` hands it back on the next
// load (`data` holds it where `ready` is missing).
interface ClaudeHot<T = unknown> {
  snapshot(take: () => T): void;
  ready?(start: (data: Partial<T>) => void): void;
  data?: Partial<T>;
}

interface ClaudeHost {
  use(name: 'mcp'): Promise<ClaudeMcp | null>;
  use(name: 'sample'): Promise<ClaudeSample | null>;
  hot?: ClaudeHot;
}

declare const claude: ClaudeHost;

interface Window { claude?: ClaudeHost }
