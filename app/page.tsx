"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Send, Bot, User, StopCircle, Server, Wrench, Loader2, Check, ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn, generateUUID } from "@/lib/utils";
import { MarkdownRenderer } from "@/app/components/markdown-renderer";
import { ChatSidebar, ChatSession, MobileSidebar } from "@/app/components/chat-sidebar";
import { useMcp } from "@/components/mcp-provider";

interface ToolCall {
  id: string;
  name: string;
  args: any;
  status: 'calling' | 'completed' | 'error';
  result?: any;
}

interface Message {
  role: "user" | "model";
  content: string;
  toolCalls?: ToolCall[];
}

export default function ChatPage() {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  
  // Computed state for current messages
  const currentSession = sessions.find(s => s.id === currentSessionId);
  const messages = currentSession?.messages || [];

  const { states } = useMcp();
  const connectedServers = Object.values(states).filter(s => s.status === 'connected');
  const connectedCount = connectedServers.length;

  const [activeServerIds, setActiveServerIds] = useState<string[]>([]);
  
  // Initialize active servers when connected servers change
  useEffect(() => {
    // Determine which servers are newly connected (not previously tracked)
    // For simplicity, we can just ensure all connected servers are active by default if the list was empty,
    // or we can perserve user selection.
    // Let's preserve user selection, but default to ALL on first load/connect.
    
    // If we have no active servers set yet, set all connected.
    setActiveServerIds(prev => {
        const currentConnectedIds = connectedServers.map(s => s.config.id);
        if (prev.length === 0 && currentConnectedIds.length > 0) {
            return currentConnectedIds;
        }
        // Keep existing, but maybe remove those that are no longer connected?
        // Actually it's fine to keep them in ID list, they just won't be sent or found.
        return prev;
    });
  }, [connectedCount]); // Only re-run when count changes to avoid loops

  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  const abortControllerRef = useRef<AbortController | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Load from localStorage
  useEffect(() => {
    const savedSessions = localStorage.getItem("chat_sessions");
    if (savedSessions) {
      try {
        const parsedSessions = JSON.parse(savedSessions);
        setSessions(parsedSessions);
        
        // Restore last session or create new one if empty
        if (parsedSessions.length > 0) {
           // Sort by updatedAt desc to find most recent
           const sorted = [...parsedSessions].sort((a: any, b: any) => b.updatedAt - a.updatedAt);
           setCurrentSessionId(sorted[0].id);
        } else {
           createNewSession();
        }
      } catch (e) {
        console.error("Failed to load chat history", e);
        createNewSession();
      }
    } else {
      createNewSession();
    }
  }, []);

  // Save to localStorage whenever sessions change
  useEffect(() => {
    if (sessions.length > 0) {
      localStorage.setItem("chat_sessions", JSON.stringify(sessions));
    }
  }, [sessions]);

  // Auto scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming, currentSessionId]);

  const createNewSession = () => {
    const newSession: ChatSession = {
      id: generateUUID(),
      title: "새로운 채팅",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
    };
    
    setSessions(prev => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
    setIsSidebarOpen(false); // Mobile: close sidebar on selection
    
    setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    
    if (confirm("이 채팅방을 삭제하시겠습니까?")) {
      const newSessions = sessions.filter(s => s.id !== id);
      setSessions(newSessions);
      
      // Update localStorage immediately
      if (newSessions.length === 0) {
        localStorage.removeItem("chat_sessions");
        createNewSession();
      } else {
        localStorage.setItem("chat_sessions", JSON.stringify(newSessions));
        if (currentSessionId === id) {
          setCurrentSessionId(newSessions[0].id);
        }
      }
    }
  };

  const handleSelectSession = (id: string) => {
    setCurrentSessionId(id);
    setIsSidebarOpen(false);
    
    setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
  };

  const updateCurrentSession = (updatedFields: Partial<ChatSession>) => {
    if (!currentSessionId) return;
    
    setSessions(prev => prev.map(session => 
      session.id === currentSessionId 
        ? { ...session, ...updatedFields, updatedAt: Date.now() } 
        : session
    ));
  };
  
  const addMessageToCurrentSession = (message: Message) => {
     if (!currentSessionId) return;
     
     setSessions(prev => prev.map(session => {
        if (session.id === currentSessionId) {
           const newMessages = [...session.messages, message];
           let newTitle = session.title;
           if (message.role === "user" && session.messages.length === 0 && session.title === "새로운 채팅") {
              newTitle = message.content.slice(0, 30) + (message.content.length > 30 ? "..." : "");
           }
           
           return {
              ...session,
              title: newTitle,
              messages: newMessages,
              updatedAt: Date.now()
           };
        }
        return session;
     }));
  };
  
  const updateLastMessageInCurrentSession = (updater: (msg: Message) => Message) => {
     if (!currentSessionId) return;

     setSessions(prev => prev.map(session => {
        if (session.id === currentSessionId) {
           const newMessages = [...session.messages];
           if (newMessages.length > 0) {
              const lastIdx = newMessages.length - 1;
              newMessages[lastIdx] = updater({ ...newMessages[lastIdx] });
           }
           return { ...session, messages: newMessages };
        }
        return session;
     }));
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
  };

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
      setIsStreaming(false);
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const currentInput = inputRef.current ? inputRef.current.value : input;
    
    if (!currentInput.trim() || isLoading) return;

    const userMessage = currentInput.trim();
    setInput("");
    if (inputRef.current) inputRef.current.value = "";
    
    // 1. Add user message
    const userMsgObj: Message = { role: "user", content: userMessage };
    addMessageToCurrentSession(userMsgObj);
    
    setIsLoading(true);
    setIsStreaming(true);

    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    
    const historyForApi = messages.map(m => ({ role: m.role, content: m.content })); // simplified history

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message: userMessage,
          history: historyForApi, 
          serverIds: activeServerIds.length > 0 ? activeServerIds : undefined
        }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || "Failed to fetch response");
      }

      if (!response.body) throw new Error("No response body");

      // 2. Placeholder for AI response
      const aiMsgObj: Message = { role: "model", content: "", toolCalls: [] };
      addMessageToCurrentSession(aiMsgObj);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n\n");
        buffer = lines.pop() || "";
        
        for (const line of lines) {
          if (line.startsWith("data: ")) {
            const jsonStr = line.slice(6);
            try {
              const data = JSON.parse(jsonStr);
              
              updateLastMessageInCurrentSession((msg) => {
                const newMsg = { ...msg };
                
                switch (data.type) {
                    case 'text':
                        newMsg.content = (newMsg.content || "") + data.content;
                        break;
                    case 'tool_call':
                        const toolCall: ToolCall = {
                            id: generateUUID(), // Assign a local ID for UI tracking
                            name: data.name,
                            args: data.args,
                            status: 'calling'
                        };
                        newMsg.toolCalls = [...(newMsg.toolCalls || []), toolCall];
                        break;
                    case 'tool_result':
                        // Find the last matching calling tool or strictly by name? 
                        // Since we don't get an ID from backend, we assume sequential for now.
                        // Better: backend should return an ID, but we didn't implement that.
                        // We'll find the last 'calling' tool with the same name.
                        if (newMsg.toolCalls) {
                            const callIdx = newMsg.toolCalls.findIndex(c => c.name === data.name && c.status === 'calling');
                            if (callIdx !== -1) {
                                newMsg.toolCalls[callIdx] = {
                                    ...newMsg.toolCalls[callIdx],
                                    status: 'completed',
                                    result: data.result
                                };
                            }
                        }
                        break;
                    case 'error':
                        newMsg.content += `\n\n[Error: ${data.message}]`;
                        break;
                    case 'done':
                        // Stream finished
                        break;
                }
                return newMsg;
              });

            } catch (e) {
              console.error("Failed to parse SSE data", e);
            }
          }
        }
      }
    } catch (error: any) {
      if (error.name === "AbortError") {
        console.log("Request aborted");
      } else {
        console.error("Error sending message:", error);
         const errorMsg: Message = { role: "model", content: `Error: ${error.message || "Something went wrong."}` };
         addMessageToCurrentSession(errorMsg);
      }
    } finally {
      setIsLoading(false);
      setIsStreaming(false);
      abortControllerRef.current = null;
      setTimeout(() => {
        inputRef.current?.focus();
      }, 100);
    }
  };

  const isInputEmpty = !input.trim() && (!inputRef.current || !inputRef.current.value.trim());

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      {/* Desktop Sidebar */}
      <div className="hidden w-64 md:flex">
        <ChatSidebar 
           sessions={sessions}
           currentSessionId={currentSessionId}
           onSelectSession={handleSelectSession}
           onCreateSession={createNewSession}
           onDeleteSession={deleteSession}
        />
      </div>

      {/* Main Chat Area */}
      <div className="flex flex-1 flex-col overflow-hidden">
         <Card className="flex h-full flex-col overflow-hidden rounded-none border-0 border-l shadow-none md:border-l">
            <CardHeader className="flex flex-row items-center gap-3 border-b bg-muted/20 px-6 py-4">
               {/* Mobile Sidebar Toggle */}
               <MobileSidebar isOpen={isSidebarOpen} onOpenChange={setIsSidebarOpen}>
                  <ChatSidebar 
                     sessions={sessions}
                     currentSessionId={currentSessionId}
                     onSelectSession={handleSelectSession}
                     onCreateSession={createNewSession}
                     onDeleteSession={deleteSession}
                     className="border-r-0"
                  />
               </MobileSidebar>

               <div className="flex items-center gap-2 flex-1">
                  <Link href="/mcp-management">
                    <Button variant="ghost" size="icon" className="relative text-muted-foreground hover:text-foreground" title="MCP Management">
                      <Server size={20} />
                      {connectedCount > 0 && (
                        <span className="absolute top-1 right-1 w-2 h-2 bg-green-500 rounded-full border border-background" />
                      )}
                    </Button>
                  </Link>
                  <Avatar className="h-9 w-9 border-2 border-primary/20">
                     <AvatarImage src="/bot-avatar.png" alt="AI" />
                     <AvatarFallback className="bg-primary text-primary-foreground"><Bot size={20} /></AvatarFallback>
                  </Avatar>
                  <div>
                     <CardTitle className="text-lg font-bold">Gemini AI Chat</CardTitle>
                     <p className="text-xs text-muted-foreground">Powered by gemini-1.5-flash</p>
                  </div>
               </div>

               {/* MCP Tools Toggle */}
               <Popover>
                 <PopoverTrigger asChild>
                   <Button variant="outline" size="sm" className="ml-auto gap-2">
                     <Wrench className="w-4 h-4" />
                     Tools
                     <span className="bg-primary/10 text-primary px-1.5 py-0.5 rounded text-xs font-mono">
                       {activeServerIds.length} / {connectedCount}
                     </span>
                     <ChevronDown className="w-3 h-3 opacity-50" />
                   </Button>
                 </PopoverTrigger>
                 <PopoverContent className="w-64 p-3" align="end">
                   <div className="space-y-3">
                     <div className="flex items-center justify-between pb-2 border-b">
                       <h4 className="font-medium text-sm">Connected Servers</h4>
                       <Link href="/mcp-management" className="text-xs text-blue-500 hover:underline flex items-center gap-1">
                         Manage <Plus className="w-3 h-3" />
                       </Link>
                     </div>
                     {connectedServers.length === 0 ? (
                       <div className="text-xs text-muted-foreground text-center py-2">
                         No servers connected.
                       </div>
                     ) : (
                       <div className="space-y-2 max-h-[300px] overflow-auto">
                         {connectedServers.map(server => (
                           <div key={server.config.id} className="flex items-center space-x-2">
                             <Checkbox 
                               id={`server-${server.config.id}`} 
                               checked={activeServerIds.includes(server.config.id)}
                               onCheckedChange={(checked) => {
                                 if (checked) {
                                   setActiveServerIds(prev => [...prev, server.config.id]);
                                 } else {
                                   setActiveServerIds(prev => prev.filter(id => id !== server.config.id));
                                 }
                               }}
                             />
                             <Label 
                               htmlFor={`server-${server.config.id}`}
                               className="text-sm font-normal flex-1 truncate cursor-pointer"
                             >
                               {server.config.name}
                             </Label>
                             <div className="text-[10px] text-muted-foreground border px-1 rounded">
                               {server.tools.length}
                             </div>
                           </div>
                         ))}
                       </div>
                     )}
                   </div>
                 </PopoverContent>
               </Popover>
            </CardHeader>
            
            <CardContent className="flex-1 overflow-hidden p-0">
               <ScrollArea className="h-full p-4" ref={scrollAreaRef}>
                  <div className="flex flex-col gap-4 pb-4">
                     {messages.length === 0 && (
                        <div className="flex flex-col items-center justify-center py-20 text-center text-muted-foreground opacity-50">
                           <Bot size={64} className="mb-4" />
                           <p className="text-lg font-medium">무엇이든 물어보세요!</p>
                           <p className="text-sm">Gemini AI가 답변해드립니다.</p>
                        </div>
                     )}
                     
                     {messages.map((msg, index) => (
                        <div
                           key={index}
                           className={cn(
                              "flex w-full gap-3",
                              msg.role === "user" ? "flex-row-reverse" : "flex-row"
                           )}
                        >
                           <Avatar className={cn(
                              "h-8 w-8 border",
                              msg.role === "user" ? "bg-secondary" : "bg-primary"
                           )}>
                              <AvatarFallback className={cn(
                                 msg.role === "user" ? "text-secondary-foreground" : "text-primary-foreground"
                              )}>
                                 {msg.role === "user" ? <User size={16} /> : <Bot size={16} />}
                              </AvatarFallback>
                           </Avatar>
                           
                           <div
                              className={cn(
                                 "relative max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-sm md:max-w-[75%]",
                                 msg.role === "user" 
                                 ? "bg-primary text-primary-foreground rounded-tr-sm" 
                                 : "bg-muted text-foreground rounded-tl-sm border"
                              )}
                           >
                              {/* Tool Calls Visualization */}
                              {msg.toolCalls && msg.toolCalls.length > 0 && (
                                <div className="flex flex-col gap-2 mb-3">
                                  {msg.toolCalls.map((call: ToolCall) => (
                                    <div key={call.id} className="bg-background/50 border rounded-lg p-2 text-xs">
                                      <div className="flex items-center gap-2 mb-1">
                                        <div className={cn(
                                            "p-1 rounded-full",
                                            call.status === 'calling' ? "bg-yellow-500/10 text-yellow-600 animate-pulse" : 
                                            call.status === 'completed' ? "bg-green-500/10 text-green-600" : 
                                            "bg-red-500/10 text-red-600"
                                        )}>
                                            {call.status === 'calling' ? <Loader2 className="w-3 h-3 animate-spin" /> : 
                                             call.status === 'completed' ? <Check className="w-3 h-3" /> : 
                                             <Wrench className="w-3 h-3" />}
                                        </div>
                                        <span className="font-semibold font-mono">{call.name}</span>
                                        <span className="ml-auto text-muted-foreground text-[10px] uppercase">{call.status}</span>
                                      </div>
                                      
                                      <div className="pl-6 space-y-1">
                                          <div className="font-mono text-muted-foreground opacity-80 break-all">
                                              {JSON.stringify(call.args)}
                                          </div>
                                          
                                          {call.result && (
                                              <div className="mt-2 pt-2 border-t border-border/50">
                                                  <div className="font-semibold text-[10px] text-muted-foreground mb-1">RESULT</div>
                                                  <div className="font-mono bg-background/50 rounded p-1.5 overflow-auto max-h-32 whitespace-pre-wrap text-foreground/80">
                                                      {typeof call.result === 'string' ? call.result : JSON.stringify(call.result, null, 2)}
                                                  </div>
                                              </div>
                                          )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {msg.role === "user" ? (
                                 <div className="whitespace-pre-wrap leading-relaxed">
                                 {msg.content}
                                 </div>
                              ) : (
                                 <MarkdownRenderer content={msg.content} />
                              )}
                           </div>
                        </div>
                     ))}
                     
                     {isLoading && !isStreaming && (
                        <div className="flex w-full gap-3">
                           <Avatar className="h-8 w-8 border bg-primary">
                              <AvatarFallback className="text-primary-foreground">
                                 <Bot size={16} />
                              </AvatarFallback>
                           </Avatar>
                           <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm bg-muted px-4 py-3 border">
                              <span className="h-2 w-2 animate-bounce rounded-full bg-foreground/30 [animation-delay:-0.3s]"></span>
                              <span className="h-2 w-2 animate-bounce rounded-full bg-foreground/30 [animation-delay:-0.15s]"></span>
                              <span className="h-2 w-2 animate-bounce rounded-full bg-foreground/30"></span>
                           </div>
                        </div>
                     )}
                     
                     <div ref={messagesEndRef} />
                  </div>
               </ScrollArea>
            </CardContent>
            
            <CardFooter className="flex flex-col gap-2 border-t bg-muted/20 p-4">
               <form onSubmit={handleSubmit} className="flex w-full gap-2">
                  <Input
                     ref={inputRef}
                     value={input}
                     onChange={handleInputChange}
                     placeholder="메시지를 입력하세요..."
                     className="flex-1 bg-background shadow-sm focus-visible:ring-primary"
                     disabled={isLoading && !isStreaming}
                     autoFocus
                  />
                  
                  {isStreaming ? (
                     <Button 
                        type="button" 
                        onClick={handleStop}
                        variant="destructive"
                        className="w-12 shadow-sm"
                     >
                        <StopCircle size={18} />
                     </Button>
                  ) : (
                     <Button 
                        type="submit" 
                        disabled={isInputEmpty || isLoading}
                        className="w-12 shadow-sm"
                     >
                        <Send size={18} />
                     </Button>
                  )}
               </form>
               
               <div className="text-center">
                  <p className="text-[10px] text-muted-foreground/70">
                     ⚠️ 공용/공유 PC에서는 민감한 정보를 입력하거나 저장하지 마세요. (LocalStorage 사용됨)
                  </p>
               </div>
            </CardFooter>
         </Card>
      </div>
    </div>
  );
}
