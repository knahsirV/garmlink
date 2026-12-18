/// <reference types="svelte" />
/// <reference types="vite/client" />

// What claude.ai gives the page: its declared capabilities, reached through `claude.use`.
interface ClaudeMcp {
  callTool(server: string, tool: string, input: Record<string, unknown>, options?: { cache?: boolean }): Promise<{ payload: unknown }>;
}

interface ClaudeSample {
  json(prompt: string): Promise<unknown>;
}

interface ClaudeHost {
  use(name: 'mcp'): Promise<ClaudeMcp | null>;
  use(name: 'sample'): Promise<ClaudeSample | null>;
}

declare const claude: ClaudeHost;
