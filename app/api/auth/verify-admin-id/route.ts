import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

const DEFAULT_ADMIN_ID_SHA256 =
  '38cb001d3ceaa180c5ad0c7bdc6f1c36813b90c35895b648eb13c1a44abe6e9d';

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawId = typeof body?.adminId === 'string' ? body.adminId.trim() : '';

    if (!rawId) {
      return NextResponse.json({ valid: false });
    }

    const expectedBuffer = process.env.ADMIN_ACCESS_ID
      ? sha256Buffer(process.env.ADMIN_ACCESS_ID.trim())
      : Buffer.from(DEFAULT_ADMIN_ID_SHA256, 'hex');

    const providedBuffer = sha256Buffer(rawId);

    const valid =
      providedBuffer.length === expectedBuffer.length &&
      crypto.timingSafeEqual(providedBuffer, expectedBuffer);

    return NextResponse.json({ valid });
  } catch {
    return NextResponse.json({ valid: false }, { status: 400 });
  }
}
