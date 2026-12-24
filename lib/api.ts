import { NextResponse } from 'next/server';

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function messageOf(e: unknown): string {
  if (e instanceof Error) return e.message;
  return '服务器开小差了，请重试';
}
