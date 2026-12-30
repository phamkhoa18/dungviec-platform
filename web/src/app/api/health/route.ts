import { NextResponse } from "next/server";
import { getMongoDb } from "@/lib/db/mongo-client";

export const dynamic = "force-dynamic";

const STARTED_AT_MS = Date.now();

interface DependencyCheck {
  status: "ok" | "error";
  latency_ms: number;
  detail?: string;
  model_ready?: boolean;
}

export async function GET() {
  const aiServiceUrl = process.env.AI_SERVICE_URL || "http://127.0.0.1:8008";
  const version = process.env.APP_VERSION || "v1.0.0";

  let mongoCheck: DependencyCheck;
  const tMongo = Date.now();
  try {
    const db = await getMongoDb();
    await db.command({ ping: 1 });
    mongoCheck = {
      status: "ok",
      latency_ms: Date.now() - tMongo,
    };
  } catch (err) {
    mongoCheck = {
      status: "error",
      latency_ms: Date.now() - tMongo,
      detail: err instanceof Error ? err.message : "MongoDB ping failed",
    };
  }

  let aiCheck: DependencyCheck;
  const tAi = Date.now();
  try {
    const res = await fetch(`${aiServiceUrl}/api/v1/health`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      aiCheck = {
        status: "error",
        latency_ms: Date.now() - tAi,
        detail: `HTTP ${res.status}`,
      };
    } else {
      const body = (await res.json()) as {
        status?: string;
        model?: { custom_head_loaded?: boolean; checkpoint_exists?: boolean };
      };
      const modelReady = Boolean(
        body?.model?.custom_head_loaded ?? body?.model?.checkpoint_exists ?? true
      );
      aiCheck = {
        status: body?.status === "ok" ? "ok" : "error",
        latency_ms: Date.now() - tAi,
        model_ready: modelReady,
      };
    }
  } catch (err) {
    aiCheck = {
      status: "error",
      latency_ms: Date.now() - tAi,
      detail: err instanceof Error ? err.message : "AI service unreachable",
    };
  }

  const healthy = mongoCheck.status === "ok" && aiCheck.status === "ok";
  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      service: "dungviec-web",
      version,
      timestamp: new Date().toISOString(),
      uptime_seconds: Math.floor((Date.now() - STARTED_AT_MS) / 1000),
      checks: {
        mongodb: mongoCheck,
        ai_service: aiCheck,
      },
    },
    { status: healthy ? 200 : 503 }
  );
}
