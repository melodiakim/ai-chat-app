import { NextRequest, NextResponse } from 'next/server';
import { mcpManager } from '@/lib/mcp/mcp-manager';
import { McpServerConfig } from '@/lib/mcp/types';

export async function GET() {
  const states = mcpManager.getStates();
  return NextResponse.json(states);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const config: McpServerConfig = body;

    if (!config.id || !config.type) {
      return NextResponse.json({ error: 'Invalid config' }, { status: 400 });
    }

    const state = await mcpManager.connect(config);
    return NextResponse.json(state);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'ID is required' }, { status: 400 });
    }

    await mcpManager.disconnect(id);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

