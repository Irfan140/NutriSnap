import type { RequestHandler } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import { env } from "../config/env.config.js";
import {
  buildMealImageKey,
  createDownloadUrl,
  createUploadUrl,
  deleteObject,
  headObject,
  isR2Configured,
  isUserImageKey,
  MAX_UPLOAD_BYTES,
} from "../lib/r2.lib.js";
import {
  createQueuedAnalysis,
  deleteAnalysisById,
  failQueuedAnalysis,
  findReferencedR2Keys,
  findUserAnalysis,
  getUserMealStats,
  listUserAnalyses,
} from "../repositories/meal-analyses.repositories.js";
import { enqueueMealAnalysis, removeAnalysisJob } from "../queues/meal-analysis.queues.js";
import {
  enqueueMealAnalysisSchema,
  listMealsQuerySchema,
  mealAnalysisParamsSchema,
} from "../schemas/meal.schemas.js";
import { logger } from "../utils/logger.utils.js";
import type {
  AnalyzeMealResponse,
  MealAnalysisDeps,
  UserMealStats,
} from "../types/meal-analysis.types.js";

type ErrorResponse = {
  readonly error: string;
};

type EnqueueResponseBody = { readonly analysisId: string; readonly status: string };

type AnalysisResponseBody =
  | ({ readonly analysisId: string; readonly status: string } & Partial<
      AnalyzeMealResponse & { readonly error: string; readonly imageUrl: string }
    >)
  | ErrorResponse;

type PresignResponseBody =
  | { readonly key: string; readonly uploadUrl: string; readonly expiresInSec: number }
  | ErrorResponse;

type MealHistoryItemBody = {
  readonly id: string;
  readonly status: string;
  readonly healthScore: number | null;
  readonly summary: string | null;
  readonly error: string | null;
  readonly createdAt: string;
  readonly completedAt: string | null;
  readonly imageUrl?: string;
};

type MealHistoryPageBody =
  | {
      readonly items: readonly MealHistoryItemBody[];
      readonly page: number;
      readonly limit: number;
      readonly total: number;
    }
  | ErrorResponse;

type MealsStatsResponseBody =
  | (Omit<UserMealStats, "lastAnalyzedAt"> & { readonly lastAnalyzedAt: string | null })
  | ErrorResponse;

const defaultDeps: MealAnalysisDeps = {
  createQueuedAnalysis,
  failQueuedAnalysis,
  findReferencedR2Keys,
  findUserAnalysis,
  listUserAnalyses,
  getUserMealStats,
  removeAnalysisJob,
  deleteAnalysisById,
  deleteObject,
  enqueueMealAnalysis,
};

function unauthorized(): { status: 401; body: ErrorResponse } {
  return { status: 401, body: { error: "Unauthorized: missing or invalid session token." } };
}

export function createAiController(deps: MealAnalysisDeps = defaultDeps) {
  /**
   * Issues a short-lived presigned PUT URL so mobile uploads the meal photo
   * straight to the private R2 bucket. No image bytes flow through the API.
   */
  const requestUpload: RequestHandler<ParamsDictionary, PresignResponseBody> = async (
    req,
    res,
  ): Promise<void> => {
    const userId = req.auth?.userId;
    if (!userId) {
      const { status, body } = unauthorized();
      res.status(status).json(body);
      return;
    }
    if (!isR2Configured()) {
      res.status(503).json({ error: "Image uploads are temporarily unavailable." });
      return;
    }

    const key = buildMealImageKey(userId);
    const { uploadUrl, expiresInSec } = await createUploadUrl(key);
    res.status(200).json({ key, uploadUrl, expiresInSec });
  };

  /**
   * Accepts an R2 key the client already uploaded, verifies it exists and
   * belongs to the caller, persists a QUEUED row, and hands the work to the
   * background worker. Returns 202 immediately — poll GET /api/aifood/:id.
   */
  const enqueueAnalysis: RequestHandler<
    ParamsDictionary,
    EnqueueResponseBody | ErrorResponse
  > = async (req, res): Promise<void> => {
    const parsedBody = enqueueMealAnalysisSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res
        .status(400)
        .json({ error: parsedBody.error.issues[0]?.message ?? "Invalid request body" });
      return;
    }

    const userId = req.auth?.userId;
    if (!userId) {
      const { status, body } = unauthorized();
      res.status(status).json(body);
      return;
    }
    if (!isR2Configured()) {
      res.status(503).json({ error: "Meal analysis is temporarily unavailable." });
      return;
    }

    const imageKey = parsedBody.data.imageKey;
    if (!isUserImageKey(imageKey, userId)) {
      res.status(422).json({ error: "Invalid image key. Please upload the photo first." });
      return;
    }

    const head = await headObject(imageKey);
    if (!head) {
      res.status(422).json({ error: "Uploaded image not found. Please upload the photo first." });
      return;
    }
    if (head.contentLength > MAX_UPLOAD_BYTES) {
      res
        .status(422)
        .json({ error: "Uploaded image is too large. Please upload a smaller photo." });
      return;
    }

    const row = await deps.createQueuedAnalysis(userId, imageKey, env.OPENAI_VISION_MODEL);
    try {
      await deps.enqueueMealAnalysis({ analysisId: row.id, r2Key: imageKey });
    } catch (error) {
      logger.warn({ err: error, analysisId: row.id }, "Meal queue submission failed");
      const message = "Could not queue the analysis. Please try again.";
      if (await deps.failQueuedAnalysis(row.id, message)) {
        res.status(503).json({ error: message });
        return;
      }
      // A lost acknowledgement can arrive after the worker has claimed the row.
    }
    res.status(202).json({ analysisId: row.id, status: row.status });
  };

  /** Poll endpoint: status plus the formatted result once SUCCEEDED. */
  const getAnalysis: RequestHandler<ParamsDictionary, AnalysisResponseBody> = async (
    req,
    res,
  ): Promise<void> => {
    const parsedParams = mealAnalysisParamsSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({ error: parsedParams.error.issues[0]?.message ?? "Invalid request" });
      return;
    }

    const userId = req.auth?.userId;
    if (!userId) {
      const { status, body } = unauthorized();
      res.status(status).json(body);
      return;
    }

    const row = await deps.findUserAnalysis(parsedParams.data.id, userId);
    if (!row) {
      res.status(404).json({ error: "Analysis not found." });
      return;
    }

    let imageUrl: string | undefined;
    if (isR2Configured()) {
      try {
        imageUrl = (await createDownloadUrl(row.r2Key)).downloadUrl;
      } catch (error) {
        logger.warn({ err: error, analysisId: row.id }, "Failed to presign image view URL");
      }
    }

    if (row.status === "FAILED") {
      res.status(422).json({
        analysisId: row.id,
        status: row.status,
        error: row.error ?? "Analysis failed. Please try again.",
        ...(imageUrl ? { imageUrl } : {}),
      });
      return;
    }

    if (row.status !== "SUCCEEDED") {
      res.status(200).json({ analysisId: row.id, status: row.status });
      return;
    }

    res.status(200).json({
      analysisId: row.id,
      status: row.status,
      message: row.message ?? "",
      ...(imageUrl ? { imageUrl } : {}),
    });
  };

  /** Newest-first page of the caller's meal history (lightweight rows). */
  const listAnalyses: RequestHandler<ParamsDictionary, MealHistoryPageBody> = async (
    req,
    res,
  ): Promise<void> => {
    const parsedQuery = listMealsQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      res.status(400).json({ error: parsedQuery.error.issues[0]?.message ?? "Invalid query" });
      return;
    }

    const userId = req.auth?.userId;
    if (!userId) {
      const { status, body } = unauthorized();
      res.status(status).json(body);
      return;
    }

    const { page, limit } = parsedQuery.data;
    const { items, total } = await deps.listUserAnalyses(userId, page, limit);

    const results = await Promise.all(
      items.map(async (item): Promise<MealHistoryItemBody> => {
        let imageUrl: string | undefined;
        if (isR2Configured()) {
          try {
            imageUrl = (await createDownloadUrl(item.r2Key)).downloadUrl;
          } catch (error) {
            logger.warn({ err: error, analysisId: item.id }, "Failed to presign image view URL");
          }
        }
        return {
          id: item.id,
          status: item.status,
          healthScore: item.healthScore,
          summary: item.summary,
          error: item.error,
          createdAt: item.createdAt.toISOString(),
          completedAt: item.completedAt?.toISOString() ?? null,
          ...(imageUrl ? { imageUrl } : {}),
        };
      }),
    );

    res.status(200).json({ items: results, page, limit, total });
  };

  /** Profile stats for the caller (totals, average score, streaks). */
  const getMealsStats: RequestHandler<ParamsDictionary, MealsStatsResponseBody> = async (
    req,
    res,
  ): Promise<void> => {
    const userId = req.auth?.userId;
    if (!userId) {
      const { status, body } = unauthorized();
      res.status(status).json(body);
      return;
    }

    const stats = await deps.getUserMealStats(userId);
    res.status(200).json({
      ...stats,
      lastAnalyzedAt: stats.lastAnalyzedAt?.toISOString() ?? null,
    });
  };

  /** Deletes one analysis: drops the queued job, row, and private image. */
  const deleteAnalysis: RequestHandler<ParamsDictionary, ErrorResponse> = async (
    req,
    res,
  ): Promise<void> => {
    const parsedParams = mealAnalysisParamsSchema.safeParse(req.params);
    if (!parsedParams.success) {
      res.status(400).json({ error: parsedParams.error.issues[0]?.message ?? "Invalid request" });
      return;
    }

    const userId = req.auth?.userId;
    if (!userId) {
      const { status, body } = unauthorized();
      res.status(status).json(body);
      return;
    }

    const row = await deps.findUserAnalysis(parsedParams.data.id, userId);
    if (!row) {
      res.status(404).json({ error: "Analysis not found." });
      return;
    }

    // Best-effort: an actively processing job notices the missing row and
    // finishes as a no-op (see the processor's missing-row guards).
    await deps.removeAnalysisJob(row.id);
    await deps.deleteAnalysisById(row.id);
    try {
      const referenced = await deps.findReferencedR2Keys([row.r2Key]);
      if (!referenced.has(row.r2Key)) await deps.deleteObject(row.r2Key);
    } catch (error) {
      // The orphan sweeper backstops: log and still report success.
      logger.warn({ err: error, analysisId: row.id }, "Failed to delete R2 object with analysis");
    }

    res.status(204).end();
  };

  return {
    requestUpload,
    enqueueAnalysis,
    getAnalysis,
    listAnalyses,
    getMealsStats,
    deleteAnalysis,
  };
}
