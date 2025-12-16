"use client";

import React, { createContext, useContext, useEffect, useState } from 'react';
import { McpServerConfig, McpServerState } from '@/lib/mcp/types';

interface McpContextType {
  configs: McpServerConfig[];
  states: Record<string, McpServerState>;
  addConfig: (config: McpServerConfig) => void;
  removeConfig: (id: string) => void;
  updateConfig: (config: McpServerConfig) => void;
  connectServer: (id: string) => Promise<void>;
  disconnectServer: (id: string) => Promise<void>;
  refreshStates: () => Promise<void>;
}

const McpContext = createContext<McpContextType | undefined>(undefined);

export function McpProvider({ children }: { children: React.ReactNode }) {
  const [configs, setConfigs] = useState<McpServerConfig[]>([]);
  const [states, setStates] = useState<Record<string, McpServerState>>({});
  const [isLoaded, setIsLoaded] = useState(false);

  // Load configs from localStorage
  useEffect(() => {
    const stored = localStorage.getItem('mcp_configs');
    if (stored) {
      try {
        setConfigs(JSON.parse(stored));
      } catch (e) {
        console.error('Failed to parse mcp_configs', e);
      }
    }
    setIsLoaded(true);
  }, []);

  // Save configs to localStorage
  useEffect(() => {
    if (isLoaded) {
      localStorage.setItem('mcp_configs', JSON.stringify(configs));
    }
  }, [configs, isLoaded]);

  // Initial state fetch
  useEffect(() => {
    refreshStates();
  }, []);

  const refreshStates = async () => {
    try {
      const res = await fetch('/api/mcp');
      if (res.ok) {
        const data: McpServerState[] = await res.json();
        const stateMap: Record<string, McpServerState> = {};
        data.forEach(s => {
          stateMap[s.config.id] = s;
        });
        setStates(stateMap);
      }
    } catch (e) {
      console.error('Failed to refresh MCP states', e);
    }
  };

  const addConfig = (config: McpServerConfig) => {
    setConfigs(prev => [...prev, config]);
  };

  const removeConfig = (id: string) => {
    setConfigs(prev => prev.filter(c => c.id !== id));
    // Also disconnect if connected (optional, but good practice)
    disconnectServer(id);
  };

  const updateConfig = (config: McpServerConfig) => {
    setConfigs(prev => prev.map(c => c.id === config.id ? config : c));
  };

  const connectServer = async (id: string) => {
    const config = configs.find(c => c.id === id);
    if (!config) return;

    // Optimistic update
    setStates(prev => ({
      ...prev,
      [id]: { config, status: 'connecting', tools: [], resources: [], prompts: [] }
    }));

    try {
      const res = await fetch('/api/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || 'Failed to connect');
      }

      const newState: McpServerState = await res.json();
      setStates(prev => ({ ...prev, [id]: newState }));
    } catch (e: any) {
      console.error(e);
      setStates(prev => ({
        ...prev,
        [id]: { config, status: 'error', error: e.message, tools: [], resources: [], prompts: [] }
      }));
    }
  };

  const disconnectServer = async (id: string) => {
    try {
      await fetch(`/api/mcp?id=${id}`, { method: 'DELETE' });
      setStates(prev => {
        const next = { ...prev };
        delete next[id]; // Or mark as disconnected
        if (next[id]) {
            next[id] = { ...next[id], status: 'disconnected', tools: [], resources: [], prompts: [] };
        }
        return next;
      });
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <McpContext.Provider value={{
      configs,
      states,
      addConfig,
      removeConfig,
      updateConfig,
      connectServer,
      disconnectServer,
      refreshStates
    }}>
      {children}
    </McpContext.Provider>
  );
}

export const useMcp = () => {
  const context = useContext(McpContext);
  if (context === undefined) {
    throw new Error('useMcp must be used within a McpProvider');
  }
  return context;
};

