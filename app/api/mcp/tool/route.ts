import { NextRequest, NextResponse } from 'next/server';
import { mcpManager } from '@/lib/mcp/mcp-manager';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { serverId, toolName, args } = body;

    if (!serverId || !toolName) {
      return NextResponse.json({ error: 'Server ID and Tool Name are required' }, { status: 400 });
    }

    const result = await mcpManager.callTool(serverId, toolName, args || {});
    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Error calling tool:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

