import { GoogleGenAI, mcpToTool } from "@google/genai";
import { NextRequest, NextResponse } from "next/server";
import { mcpManager } from "@/lib/mcp/mcp-manager";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";

// Helper to wrap client for observability
function createObservableClient(
  client: Client, 
  onCall: (name: string, args: any) => void, 
  onResult: (name: string, result: any) => void
) {
  // Proxy the client to intercept callTool
  return new Proxy(client, {
    get(target, prop, receiver) {
      if (prop === 'callTool') {
        return async (params: any) => {
            onCall(params.name, params.arguments);
            try {
                // @ts-ignore - access private or protected method if needed, but callTool is public on Client
                const result = await target.callTool(params);
                onResult(params.name, result);
                return result;
            } catch (error: any) {
                onResult(params.name, { error: error.message });
                throw error;
            }
        };
      }
      return Reflect.get(target, prop, receiver);
    }
  });
}

export async function POST(req: NextRequest) {
  try {
    const { message, history, serverIds } = await req.json();

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_API_KEY is not defined" },
        { status: 500 }
      );
    }

    const ai = new GoogleGenAI({ apiKey });

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        const send = (type: string, data: any) => {
          const json = JSON.stringify({ type, ...data });
          controller.enqueue(encoder.encode(`data: ${json}\n\n`));
        };

        try {
          // Get all connected clients
          const allClients = mcpManager.getClients();
          const clients = serverIds 
            ? allClients.filter(c => {
                // We need to find the ID of the client.
                // Client object doesn't publicly expose the ID we assigned in McpManager (which is the key in the Map).
                // We might need to look it up or change how we retrieve clients.
                // Simpler: mcpManager.getStates() gives us IDs.
                // Then we get clients for those IDs.
                return true; 
              })
            : allClients;
          
          // Re-fetching clients based on IDs to be safe
          const targetClients: Client[] = [];
          if (serverIds && Array.isArray(serverIds)) {
              for (const id of serverIds) {
                  const client = mcpManager.getClient(id);
                  if (client) targetClients.push(client);
              }
          } else {
              // Default to all connected if not specified (or maybe none? User requirement implies explicit control)
              // Let's default to ALL for backward compatibility or ease of use
              targetClients.push(...mcpManager.getClients());
          }

          // Wrap clients to observe tool calls
          const tools = targetClients.map(client => {
            const observableClient = createObservableClient(
              client,
              (name, args) => send('tool_call', { name, args }),
              (name, result) => send('tool_result', { name, result })
            );
            return mcpToTool(observableClient);
          });

          // Convert history to Gemini format
          // Expected: { role: 'user' | 'model', parts: [{ text: string }] }[]
          const chatHistory = history?.map((msg: any) => ({
            role: msg.role === 'user' ? 'user' : 'model',
            parts: [{ text: msg.content }],
          })) || [];

          // Add the new user message to the conversation for generation
          // Note: generateContentStream typically takes the FULL history + new message if using 'contents', 
          // or we use a chat session.
          // Using chat session is better for history management but here we are stateless per request.
          // We'll reconstruct the full history including the new message.
          
          const contents = [
            ...chatHistory,
            { role: 'user', parts: [{ text: message }] }
          ];

          const result = await ai.models.generateContentStream({
            model: "gemini-1.5-flash",
            contents: contents,
            config: {
              tools: tools.length > 0 ? tools : undefined,
            },
          });

          for await (const chunk of result) {
            const text = chunk.text;
            if (text) {
              send('text', { content: text });
            }
          }
          
          send('done', {});
          controller.close();

        } catch (error: any) {
          console.error("Stream error:", error);
          send('error', { message: error.message || "An error occurred during generation" });
          controller.close();
        }
      },
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        "Connection": "keep-alive",
      },
    });

  } catch (error: any) {
    console.error("Error in chat route:", error);
    return NextResponse.json(
      { error: error.message || "Internal Server Error" },
      { status: 500 }
    );
  }
}
