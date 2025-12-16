export type McpServerType = 'stdio' | 'sse';

export interface McpServerConfig {
  id: string;
  name: string;
  type: McpServerType;
  // For stdio
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  // For sse
  url?: string;
  headers?: Record<string, string>;
}

export type McpConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface McpServerState {
  config: McpServerConfig;
  status: McpConnectionStatus;
  error?: string;
  tools: any[]; // Replace with specific SDK types if possible
  resources: any[];
  prompts: any[];
}

