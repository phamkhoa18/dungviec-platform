/**
 * Tầng 5 (Non-Functional Test — Bảo mật, Hiệu năng, Chịu tải đồng thời & Health Check):
 * Kiểm chứng định lượng các yêu cầu phi chức năng NFR-01..NFR-12:
 * - Chống giả mạo/hết hạn token phiên HMAC-SHA256 (NFR-01)
 * - Chống tấn công tràn bộ nhớ raw_text > 100.000 ký tự (NFR-05)
 * - Chịu tải 25 truy vấn đồng thời (0% lỗi HTTP, độ trễ phân vị p95 < 500 ms) (NFR-08, NFR-09)
 * - Kiểm tra sức khỏe phụ thuộc GET /api/health (TC2.6 / NFR-07).
 */
import { closeTestMongo, resetAndSeedTestDb, withSession } from "../helpers/next-test-context";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { after, test } from "node:test";

import { POST as cvPost } from "@/app/api/cv-profiles/route";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as jobsGet } from "@/app/api/jobs/route";
import { GET as provincesGet } from "@/app/api/locations/provinces/route";
import { verifySessionToken } from "@/lib/db/store";

after(async () => {
  await closeTestMongo();
});

test("Non-Functional Security: Expired HMAC token rejection and >100k char CV payload DoS protection", async () => {
  const actors = await resetAndSeedTestDb();

  // Construct an already-expired token signed with the real test secret
  const expiredPayload = {
    userId: actors.cand1.id,
    userObjectId: actors.cand1._id,
    email: actors.cand1.email,
    role: "candidate",
    fullName: actors.cand1.full_name,
    exp: Date.now() - 10_000,
  };
  const dataB64 = Buffer.from(JSON.stringify(expiredPayload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", process.env.JWT_SECRET!)
    .update(dataB64)
    .digest("base64url");
  assert.equal(verifySessionToken(`${dataB64}.${sig}`), null);

  // Oversized raw_text > 100,000 chars rejected with HTTP 400 (NFR-05)
  const hugeText = "A".repeat(100_050);
  const dosRes = await withSession(actors.cand1Token, () =>
    cvPost(
      new Request("http://localhost/api/cv-profiles", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ file_name: "dos.pdf", raw_text: hugeText }),
      })
    )
  );
  assert.equal(dosRes.result.status, 400);
});

test("Non-Functional Performance & Concurrency: 25 parallel read requests achieve 0% errors and p95 < 500 ms", async () => {
  const actors = await resetAndSeedTestDb();
  // Làm nóng bộ đệm danh mục tỉnh/thành một lần để không tính độ trễ mạng bên thứ ba vào phép đo nội bộ
  await provincesGet();

  const latencies: number[] = [];
  const tasks = Array.from({ length: 25 }, async (_, idx) => {
    const t0 = performance.now();
    const res =
      idx % 5 === 0
        ? (await withSession(null, () => provincesGet())).result
        : (
            await withSession(actors.hrAToken, () =>
              jobsGet(new Request("http://localhost/api/jobs?scope=hr"))
            )
          ).result;
    const elapsed = performance.now() - t0;
    latencies.push(elapsed);
    assert.equal(res.status, 200);
  });

  await Promise.all(tasks);
  latencies.sort((a, b) => a - b);
  const p95 = latencies[Math.floor(latencies.length * 0.95)];
  assert.equal(latencies.length, 25);
  assert.ok(p95 < 500, `Expected p95 < 500ms, measured ${p95.toFixed(1)}ms`);

  // Health probe verifies MongoDB check latency & structured payload
  const hRes = await healthGet();
  assert.ok(hRes.status === 200 || hRes.status === 503);
  const hBody = (await hRes.json()) as { checks: { mongodb: { status: string } } };
  assert.equal(hBody.checks.mongodb.status, "ok");
});
