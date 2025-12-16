"use client";

import React from "react";
import { Plus, MessageSquare, Trash2, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn, formatDate } from "@/lib/utils";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: any[]; // Message[] 타입을 여기서 재정의하지 않고 any로 처리하거나 공통 타입으로 분리 필요
}

interface ChatSidebarProps {
  sessions: ChatSession[];
  currentSessionId: string | null;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onDeleteSession: (id: string, e: React.MouseEvent) => void;
  className?: string;
}

export function ChatSidebar({
  sessions,
  currentSessionId,
  onSelectSession,
  onCreateSession,
  onDeleteSession,
  className,
}: ChatSidebarProps) {
  return (
    <div className={cn("flex h-full w-full flex-col border-r bg-muted/20", className)}>
      <div className="p-4">
        <Button
          onClick={onCreateSession}
          className="w-full justify-start gap-2 shadow-sm"
          variant="default"
        >
          <Plus size={16} />
          새로운 채팅
        </Button>
      </div>
      
      <div className="flex-1 overflow-hidden px-2">
         <ScrollArea className="h-full">
            <div className="flex flex-col gap-1 pb-4">
               {sessions.length === 0 && (
                  <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                    저장된 대화가 없습니다.
                  </div>
               )}
               
               {sessions.map((session) => (
                  <div
                    key={session.id}
                    className={cn(
                      "group relative flex w-full cursor-pointer flex-row items-center gap-2 rounded-md px-3 py-3 text-left transition-colors hover:bg-muted/50",
                      currentSessionId === session.id ? "bg-secondary shadow-sm hover:bg-secondary" : "hover:bg-accent hover:text-accent-foreground"
                    )}
                    onClick={() => onSelectSession(session.id)}
                  >
                    <MessageSquare size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
                    <div className="flex flex-1 flex-col gap-1 overflow-hidden">
                      <span className="truncate text-sm font-medium">
                        {session.title || "새로운 채팅"}
                      </span>
                      <span className="truncate text-[10px] text-muted-foreground">
                        {formatDate(session.updatedAt)}
                      </span>
                    </div>
                    
                    <div 
                      className={cn(
                        "absolute right-2 top-1/2 -translate-y-1/2 opacity-0 transition-opacity",
                        "group-hover:opacity-100 focus-within:opacity-100",
                        currentSessionId === session.id && "opacity-100" 
                      )}
                    >
                       <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                          onClick={(e) => onDeleteSession(session.id, e)}
                          title="삭제"
                       >
                          <Trash2 size={14} />
                       </Button>
                    </div>
                  </div>
               ))}
            </div>
         </ScrollArea>
      </div>
    </div>
  );
}

// Mobile Drawer Component
export function MobileSidebar({ 
  children, 
  isOpen, 
  onOpenChange 
}: { 
  children: React.ReactNode; 
  isOpen?: boolean; 
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <Sheet open={isOpen} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden">
          <Menu size={20} />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="p-0 w-80">
        {children}
      </SheetContent>
    </Sheet>
  );
}
