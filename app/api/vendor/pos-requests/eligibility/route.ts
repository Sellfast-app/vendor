import { NextRequest, NextResponse } from "next/server";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "");

export async function GET(request: NextRequest) {
  const accessToken = request.cookies.get("accessToken")?.value;
  const storeId = request.cookies.get("store_id")?.value;
  if (!accessToken) return NextResponse.json({ status: "failed", message: "Authentication required" }, { status: 401 });
  if (!storeId) return NextResponse.json({ status: "failed", message: "Store not found for this account" }, { status: 400 });
  if (!API_BASE_URL) return NextResponse.json({ status: "failed", message: "API is not configured" }, { status: 503 });

  try {
    const url = new URL(`${API_BASE_URL}/api/vendor/pos-requests/eligibility`);
    url.searchParams.set("store_id", storeId);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });
    const text = await response.text();
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      console.error("POS eligibility API returned a non-JSON response", {
        status: response.status,
        contentType: response.headers.get("content-type"),
      });
      return NextResponse.json({
        status: "failed",
        message: `POS eligibility service returned an unexpected response (HTTP ${response.status}). Confirm NEXT_PUBLIC_API_BASE_URL points to the API deployment with POS request support.`,
      }, { status: 502 });
    }
    return NextResponse.json(data, { status: response.status });
  } catch {
    return NextResponse.json({ status: "failed", message: "Unable to reach the API" }, { status: 502 });
  }
}
