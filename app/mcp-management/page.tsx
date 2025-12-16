"use client";

import React, { useState } from 'react';
import { useMcp } from '@/components/mcp-provider';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { McpServerConfig } from '@/lib/mcp/types';
import { Plus, Trash2, Power, PowerOff, Play, Terminal, Globe } from 'lucide-react';

export default function McpManagementPage() {
  const { configs, states, addConfig, removeConfig, connectServer, disconnectServer } = useMcp();
  const [selectedServerId, setSelectedServerId] = useState<string | null>(null);

  // Form state
  const [newServerName, setNewServerName] = useState('');
  const [newServerType, setNewServerType] = useState<'stdio' | 'sse'>('stdio');
  const [newServerCommand, setNewServerCommand] = useState('');
  const [newServerArgs, setNewServerArgs] = useState('');
  const [newServerUrl, setNewServerUrl] = useState('');
  const [newServerHeaders, setNewServerHeaders] = useState('{}');
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  const handleAddServer = () => {
    let headers: Record<string, string> | undefined;
    try {
        if (newServerHeaders && newServerType === 'sse') {
            headers = JSON.parse(newServerHeaders);
        }
    } catch (e) {
        alert("Invalid JSON for headers");
        return;
    }

    const id = crypto.randomUUID();
    const config: McpServerConfig = {
      id,
      name: newServerName,
      type: newServerType,
      command: newServerType === 'stdio' ? newServerCommand : undefined,
      args: newServerType === 'stdio' && newServerArgs ? newServerArgs.split(' ') : undefined,
      url: newServerType === 'sse' ? newServerUrl : undefined,
      headers: newServerType === 'sse' ? headers : undefined,
    };
    addConfig(config);
    setNewServerName('');
    setNewServerCommand('');
    setNewServerArgs('');
    setNewServerUrl('');
    setNewServerHeaders('{}');
    setIsSheetOpen(false);
  };

  const selectedConfig = configs.find(c => c.id === selectedServerId);
  const selectedState = selectedServerId ? states[selectedServerId] : undefined;

  return (
    <div className="container mx-auto p-6 h-[calc(100vh-4rem)] flex gap-6">
      {/* Sidebar: Server List */}
      <div className="w-1/3 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">MCP Servers</h1>
          <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
            <SheetTrigger asChild>
              <Button size="sm"><Plus className="w-4 h-4 mr-2" /> Add Server</Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Add MCP Server</SheetTitle>
                <SheetDescription>Configure a new MCP server connection.</SheetDescription>
              </SheetHeader>
              <div className="grid gap-4 py-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Name</label>
                  <Input value={newServerName} onChange={e => setNewServerName(e.target.value)} placeholder="My Server" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">Type</label>
                  <div className="flex gap-2">
                    <Button 
                      variant={newServerType === 'stdio' ? 'default' : 'outline'} 
                      onClick={() => setNewServerType('stdio')}
                      className="flex-1"
                    >
                      STDIO
                    </Button>
                    <Button 
                      variant={newServerType === 'sse' ? 'default' : 'outline'} 
                      onClick={() => setNewServerType('sse')}
                      className="flex-1"
                    >
                      SSE
                    </Button>
                  </div>
                </div>
                {newServerType === 'stdio' ? (
                  <>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Command</label>
                      <Input value={newServerCommand} onChange={e => setNewServerCommand(e.target.value)} placeholder="npx, python, etc." />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Arguments (space separated)</label>
                      <Input value={newServerArgs} onChange={e => setNewServerArgs(e.target.value)} placeholder="-y @modelcontextprotocol/server-filesystem ..." />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">URL</label>
                      <Input value={newServerUrl} onChange={e => setNewServerUrl(e.target.value)} placeholder="http://localhost:3000/sse" />
                    </div>
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Headers (JSON)</label>
                      <textarea 
                          className="w-full h-20 p-2 text-xs font-mono border rounded bg-background resize-none"
                          value={newServerHeaders} 
                          onChange={e => setNewServerHeaders(e.target.value)} 
                          placeholder='{"Authorization": "Bearer token"}' 
                      />
                    </div>
                  </>
                )}
                <Button onClick={handleAddServer}>Save Server</Button>
              </div>
            </SheetContent>
          </Sheet>
        </div>

        <ScrollArea className="flex-1">
          <div className="space-y-3 pr-4">
            {configs.map(config => {
              const state = states[config.id];
              const isConnected = state?.status === 'connected';
              const isConnecting = state?.status === 'connecting';
              const isError = state?.status === 'error';

              return (
                <Card 
                  key={config.id} 
                  className={`cursor-pointer transition-colors ${selectedServerId === config.id ? 'border-primary' : ''}`}
                  onClick={() => setSelectedServerId(config.id)}
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex justify-between items-start">
                      <CardTitle className="text-base font-medium flex items-center gap-2">
                        {config.type === 'stdio' ? <Terminal className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                        {config.name}
                      </CardTitle>
                      <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500' : isError ? 'bg-red-500' : isConnecting ? 'bg-yellow-500' : 'bg-gray-300'}`} />
                    </div>
                    <CardDescription className="text-xs truncate">
                      {config.type === 'stdio' ? `${config.command} ${config.args?.join(' ')}` : config.url}
                    </CardDescription>
                  </CardHeader>
                  <CardFooter className="p-4 pt-0 flex justify-end gap-2">
                    <Button 
                      size="sm" 
                      variant="outline" 
                      onClick={(e) => {
                        e.stopPropagation();
                        if (isConnected) disconnectServer(config.id);
                        else connectServer(config.id);
                      }}
                      disabled={isConnecting}
                    >
                      {isConnecting ? '...' : isConnected ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
                    </Button>
                    <Button 
                      size="sm" 
                      variant="destructive" 
                      onClick={(e) => {
                        e.stopPropagation();
                        removeConfig(config.id);
                        if (selectedServerId === config.id) setSelectedServerId(null);
                      }}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </CardFooter>
                </Card>
              );
            })}
          </div>
        </ScrollArea>
      </div>

      {/* Main Content: Server Details */}
      <div className="flex-1 flex flex-col bg-muted/20 rounded-lg p-6 overflow-hidden">
        {selectedConfig ? (
          <div className="h-full flex flex-col gap-6">
             <div>
              <h2 className="text-2xl font-bold mb-2">{selectedConfig.name}</h2>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <span className="bg-muted px-2 py-1 rounded uppercase text-xs font-semibold tracking-wider">{selectedConfig.type}</span>
                <span>ID: {selectedConfig.id}</span>
                <span>Status: {states[selectedConfig.id]?.status || 'disconnected'}</span>
              </div>
              {states[selectedConfig.id]?.error && (
                <div className="mt-2 text-red-500 text-sm bg-red-50 p-2 rounded">
                  Error: {states[selectedConfig.id]?.error}
                </div>
              )}
            </div>

            {selectedState?.status === 'connected' ? (
              <div className="flex-1 flex flex-col gap-4 overflow-hidden min-h-0">
                <div className="grid grid-cols-3 gap-4 flex-shrink-0">
                  <StatCard title="Tools" count={selectedState.tools.length} />
                  <StatCard title="Resources" count={selectedState.resources.length} />
                  <StatCard title="Prompts" count={selectedState.prompts.length} />
                </div>

                <div className="flex-1 border rounded-lg bg-background flex flex-col overflow-hidden min-h-0">
                  <div className="p-4 border-b font-medium bg-muted/50 flex-shrink-0">Tools</div>
                  <ScrollArea className="flex-1 h-full">
                     <div className="p-4 pb-8">
                       {selectedState.tools.map((tool: any) => (
                         <ToolItem key={tool.name} tool={tool} serverId={selectedConfig.id} />
                       ))}
                       {selectedState.tools.length === 0 && (
                         <div className="text-center text-muted-foreground py-8">No tools available</div>
                       )}
                     </div>
                  </ScrollArea>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center text-muted-foreground">
                Connect to this server to view capabilities
              </div>
            )}
          </div>
        ) : (
          <div className="h-full flex items-center justify-center text-muted-foreground">
            Select a server to view details
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ title, count }: { title: string, count: number }) {
  return (
    <Card>
      <CardContent className="p-4 flex flex-col items-center justify-center">
        <span className="text-2xl font-bold">{count}</span>
        <span className="text-xs text-muted-foreground uppercase">{title}</span>
      </CardContent>
    </Card>
  );
}

function ToolItem({ tool, serverId }: { tool: any, serverId: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [args, setArgs] = useState('{}');
  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleExecute = async () => {
    setLoading(true);
    setResult(null);
    try {
      const parsedArgs = JSON.parse(args);
      const res = await fetch('/api/mcp/tool', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverId, toolName: tool.name, args: parsedArgs })
      });
      const data = await res.json();
      setResult(JSON.stringify(data, null, 2));
    } catch (e: any) {
      setResult(`Error: ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border rounded-lg mb-3 last:mb-0 overflow-hidden">
      <div 
        className="p-3 bg-card hover:bg-muted/50 flex justify-between items-center cursor-pointer"
        onClick={() => setIsExpanded(!isExpanded)}
      >
        <div>
          <div className="font-medium">{tool.name}</div>
          <div className="text-xs text-muted-foreground">{tool.description}</div>
        </div>
        <Button variant="ghost" size="sm"><Play className="w-3 h-3" /></Button>
      </div>
      
      {isExpanded && (
        <div className="p-3 bg-muted/30 border-t space-y-3">
          <div className="text-xs font-mono bg-muted p-2 rounded whitespace-pre-wrap">
            {JSON.stringify(tool.inputSchema, null, 2)}
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Arguments (JSON)</label>
            <textarea 
              className="w-full h-20 p-2 text-xs font-mono border rounded bg-background"
              value={args}
              onChange={e => setArgs(e.target.value)}
            />
          </div>
          <div className="flex justify-end">
            <Button size="sm" onClick={handleExecute} disabled={loading}>
              {loading ? 'Running...' : 'Execute'}
            </Button>
          </div>
          {result && (
            <div className="bg-black text-white p-3 rounded text-xs font-mono whitespace-pre-wrap overflow-auto max-h-40">
              {result}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

