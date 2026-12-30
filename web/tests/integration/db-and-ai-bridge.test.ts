/**
 * Tầng 2 (Integration Test): Kiểm thử tích hợp MongoDB (28 chỉ mục, Partial Unique Index QT-02,
 * tự đóng tin quá hạn enforceJobDeadlines) và cầu nối Python AI Microservice (ai-client.ts QT-06).
 */
import { resetAndSeedTestDb } from "../helpers/next-test-context";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

import {
  callPythonEvaluateFit,
  callPythonModelInfo,
  callPythonParseCv,
} from "@/lib/db/ai-client";
import {
  COLLECTION_KEYS,
  ensureMongoIndexes,
  fromMongoDoc,
  getMongoDb,
  toBsonId,
  toMongoDoc,
} from "@/lib/db/mongo-client";
import { enforceJobDeadlines, generateObjectId, readDb, writeDb } from "@/lib/db/store";

test("Integration: MongoDB initializes all 28 indexes and enforces QT-02 partial unique index", async () => {
  const actors = await resetAndSeedTestDb();
  const db = await getMongoDb();
  await ensureMongoIndexes(db);

  let totalCustomIndexes = 0;
  for (const col of COLLECTION_KEYS) {
    const idxList = await db.collection(col).indexes();
    totalCustomIndexes += idxList.filter((i) => i.name !== "_id_").length;
  }
  assert.equal(totalCustomIndexes, 28);

  // Round-trip BSON ObjectId helpers
  const hex = "671a00000000000000000999";
  const mongoDoc = toMongoDoc({ _id: hex, id: 999, name: "BSON Check" });
  assert.equal(toBsonId(hex).toHexString(), hex);
  const plainDoc = fromMongoDoc<{ _id: string; id: number; name: string }>(mongoDoc);
  assert.equal(plainDoc._id, hex);

  // QT-02: Partial unique index blocks duplicate active application on (job_id, candidate_id)
  const apps = db.collection("applications");
  await apps.insertOne({
    id: 5001,
    job_id: 101,
    candidate_id: actors.cand1.id,
    status: "pending",
  });

  await assert.rejects(
    () =>
      apps.insertOne({
        id: 5002,
        job_id: 101,
        candidate_id: actors.cand1.id,
        status: "reviewing",
      }),
    /E11000/
  );

  // Once withdrawn, candidate CAN re-apply to the same job (AC-06.5)
  await apps.updateOne({ id: 5001 }, { $set: { status: "withdrawn" } });
  await apps.insertOne({
    id: 5003,
    job_id: 101,
    candidate_id: actors.cand1.id,
    status: "pending",
  });
  assert.equal(await apps.countDocuments({ job_id: 101, candidate_id: actors.cand1.id }), 2);
});

test("Integration: enforceJobDeadlines auto-closes expired active jobs (AC-03.4 / Tuần 13)", async () => {
  const actors = await resetAndSeedTestDb();
  const state = await readDb();
  const now = new Date().toISOString();

  state.jobs.push(
    {
      _id: generateObjectId(),
      id: 1,
      company_id: actors.companyA.id,
      company_object_id: actors.companyA._id,
      hr_user_id: actors.hrA.id,
      title: "Tin đã quá hạn hôm qua",
      slug: "tin-qua-han-1",
      job_category: "Công nghệ thông tin",
      description: "Mô tả công việc đầy đủ trên 20 ký tự.",
      requirements: "Python",
      jd_text: "Mô tả công việc đầy đủ trên 20 ký tự. Python",
      required_skills: ["Python"],
      location: "TP. Hồ Chí Minh",
      salary_range: "20 - 30 triệu",
      salary_min: 20,
      salary_max: 30,
      salary_negotiable: false,
      experience_required: "1 năm",
      employment_type: "Toàn thời gian",
      deadline: "2023-05-01",
      status: "active",
      view_count: 0,
      created_at: now,
      updated_at: now,
    },
    {
      _id: generateObjectId(),
      id: 2,
      company_id: actors.companyA.id,
      company_object_id: actors.companyA._id,
      hr_user_id: actors.hrA.id,
      title: "Tin đang mở còn hạn",
      slug: "tin-con-han-2",
      job_category: "Công nghệ thông tin",
      description: "Mô tả công việc đầy đủ trên 20 ký tự.",
      requirements: "FastAPI",
      jd_text: "Mô tả công việc đầy đủ trên 20 ký tự. FastAPI",
      required_skills: ["FastAPI"],
      location: "TP. Hồ Chí Minh",
      salary_range: "20 - 30 triệu",
      salary_min: 20,
      salary_max: 30,
      salary_negotiable: false,
      experience_required: "1 năm",
      employment_type: "Toàn thời gian",
      deadline: "2099-12-31",
      status: "active",
      view_count: 0,
      created_at: now,
      updated_at: now,
    }
  );
  state.counters.jobs = 2;
  await writeDb(state);

  const reloaded = await readDb();
  await enforceJobDeadlines(reloaded);
  assert.equal(reloaded.jobs.find((j) => j.id === 1)?.status, "closed");
  assert.equal(reloaded.jobs.find((j) => j.id === 2)?.status, "active");
});

test("Integration: Web <-> Python AI Service bridge parses real PDF and evaluates bilingual fit", async () => {
  const info = await callPythonModelInfo();
  assert.equal(info.status, "ok");

  const pdfPath = path.join(
    process.cwd(),
    "storage",
    "cvs",
    "Nguyen_Minh_Anh_Python_Backend_CV.pdf"
  );
  const parsed = await callPythonParseCv({
    fileName: "Nguyen_Minh_Anh_Python_Backend_CV.pdf",
    fileBuffer: fs.readFileSync(pdfPath),
  });
  assert.equal(parsed.status, "ok");
  assert.equal(parsed.file_type, "pdf");
  assert.ok(parsed.raw_text.length > 50);

  const evalRes = await callPythonEvaluateFit({
    cvText: parsed.raw_text,
    jdText:
      "Tuyển Kỹ sư Backend Python có kinh nghiệm xây dựng REST API với FastAPI, PostgreSQL/MongoDB và Docker.",
    requiredSkills: ["Python", "FastAPI", "Docker"],
  });
  assert.ok(evalRes.match_score >= 60);
  assert.ok(["Good Fit", "Potential Fit"].includes(evalRes.predicted_label));
});
