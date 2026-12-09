import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "");

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const cookieStore = await cookies();
  const token = cookieStore.get("accessToken")?.value;
  const storeId = cookieStore.get("store_id")?.value;
  if (!token) return NextResponse.json({ status: "error", message: "Authentication required" }, { status: 401 });
  if (!API_BASE_URL) return NextResponse.json({ status: "error", message: "Store API is not configured" }, { status: 500 });
  if (!id || id !== storeId) return NextResponse.json({ status: "error", message: "Invalid store ID" }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const response = await fetch(`${API_BASE_URL}/api/stores/${encodeURIComponent(id)}/verify-nin`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ nin: body?.nin }),
    cache: "no-store",
  });
  const text = await response.text();
  let result: unknown;
  try { result = text ? JSON.parse(text) : {}; } catch { result = { status: "error", message: "Invalid response from verification service" }; }
  return NextResponse.json(result, { status: response.status });
}
