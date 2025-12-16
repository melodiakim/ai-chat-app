import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { McpServerConfig, McpServerState, McpConnectionStatus } from "./types";

export class McpManager {
  private static instance: McpManager;
  private clients: Map<string, Client> = new Map();
  private states: Map<string, McpServerState> = new Map();

  private constructor() {}

  public static getInstance(): McpManager {
    if (!McpManager.instance) {
      McpManager.instance = new McpManager();
    }
    return McpManager.instance;
  }

  public getStates(): McpServerState[] {
    return Array.from(this.states.values());
  }

  public getClient(id: string): Client | undefined {
    return this.clients.get(id);
  }

  public getClients(): Client[] {
    return Array.from(this.clients.values());
  }

  public getState(id: string): McpServerState | undefined {
    return this.states.get(id);
  }

  public async connect(config: McpServerConfig): Promise<McpServerState> {
    try {
      this.updateState(config.id, { config, status: 'connecting', tools: [], resources: [], prompts: [] });

      let transport;
      if (config.type === 'stdio') {
        if (!config.command) throw new Error('Command is required for stdio transport');
        transport = new StdioClientTransport({
          command: config.command,
          args: config.args,
          env: config.env
        });
      } else if (config.type === 'sse') {
        if (!config.url) throw new Error('URL is required for sse transport');
        transport = new SSEClientTransport(new URL(config.url), {
          eventSourceInit: {
            // @ts-expect-error - EventSourceInit in standard lib doesn't include headers, but polyfills do
            headers: config.headers,
          }
        });
      } else {
        throw new Error(`Unsupported transport type: ${config.type}`);
      }

      const client = new Client(
        {
          name: "mcp-client-nextjs",
          version: "1.0.0",
        },
        {
          capabilities: {
            // Client capabilities (e.g. roots, sampling)
          },
        }
      );

      await client.connect(transport);
      
      this.clients.set(config.id, client);

      // Fetch capabilities safely
      // Some servers might not implement all methods, resulting in Method not found (-32601)
      const toolsResult = await client.listTools().catch(e => {
        console.warn(`Failed to list tools for ${config.id}:`, e.message);
        return { tools: [] };
      });
      
      const resourcesResult = await client.listResources().catch(e => {
        console.warn(`Failed to list resources for ${config.id}:`, e.message);
        return { resources: [] };
      });
      
      const promptsResult = await client.listPrompts().catch(e => {
         console.warn(`Failed to list prompts for ${config.id}:`, e.message);
         return { prompts: [] };
      });

      const newState: McpServerState = {
        config,
        status: 'connected',
        tools: toolsResult.tools || [],
        resources: resourcesResult.resources || [],
        prompts: promptsResult.prompts || [],
      };

      this.states.set(config.id, newState);
      return newState;

    } catch (error: any) {
      console.error(`Failed to connect to MCP server ${config.id}:`, error);
      const errorState: McpServerState = {
        config,
        status: 'error',
        error: error.message,
        tools: [],
        resources: [],
        prompts: [],
      };
      this.states.set(config.id, errorState);
      throw error;
    }
  }

  public async disconnect(id: string): Promise<void> {
    const client = this.clients.get(id);
    if (client) {
      try {
        await client.close();
      } catch (e) {
        console.error(`Error closing client ${id}:`, e);
      }
      this.clients.delete(id);
    }
    
    const state = this.states.get(id);
    if (state) {
      this.states.set(id, { ...state, status: 'disconnected', tools: [], resources: [], prompts: [] });
    }
  }

  public async callTool(serverId: string, toolName: string, args: any): Promise<any> {
    const client = this.clients.get(serverId);
    if (!client) {
      throw new Error(`Client ${serverId} not connected`);
    }
    return await client.callTool({
      name: toolName,
      arguments: args,
    });
  }

  private updateState(id: string, update: Partial<McpServerState>) {
    const current = this.states.get(id);
    if (current) {
      this.states.set(id, { ...current, ...update });
    } else {
      // connecting state initialization handled in connect
      this.states.set(id, update as McpServerState);
    }
  }
}

// Global instance for development (hot reloading)
declare global {
  var mcpManager: McpManager | undefined;
}

export const mcpManager = global.mcpManager || McpManager.getInstance();
if (process.env.NODE_ENV !== 'production') global.mcpManager = mcpManager;

