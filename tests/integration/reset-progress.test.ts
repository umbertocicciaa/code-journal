import { beforeEach, describe, expect, it, vi } from "vitest";
import { resetProgressAction } from "@/server/actions/settings-actions";
import {
  createReviewLog,
  createSolution,
  findUserProblemById,
  listKanbanProblems,
  setUserProblemTags,
  updateUserProblem,
} from "@/server/repositories/user-problems";
import { getUserStats } from "@/server/services/stats";
import { createTestUser, seedJournalEntry, seedUserTag } from "./helpers";

const { requireSession } = vi.hoisted(() => ({
  requireSession: vi.fn(),
}));

vi.mock("@/server/session", () => ({ requireSession }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

async function seedReviewedEntry(userId: string) {
  const { entry } = await seedJournalEntry({
    userId,
    status: "solved",
    notesMd: "Keep me",
  });
  await updateUserProblem(userId, entry.id, {
    leitnerBox: 2,
    lastReviewedAt: new Date(),
    reviewCount: 1,
  });
  await createReviewLog({
    userProblemId: entry.id,
    outcome: "pass",
    fromBox: 1,
    toBox: 2,
  });
  return entry;
}

describe("reset progress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("clears kanban and review stats but keeps journal content", async () => {
    const user = await createTestUser();
    const entry = await seedReviewedEntry(user.id);
    const tag = await seedUserTag(user.id);
    await setUserProblemTags(user.id, entry.id, [tag.id]);
    await createSolution({
      userProblemId: entry.id,
      title: "Solution",
      language: "python",
      bodyMd: "pass",
    });
    requireSession.mockResolvedValue({ user: { id: user.id } });

    expect(await resetProgressAction()).toEqual({ success: true });

    expect(await listKanbanProblems(user.id)).toHaveLength(0);
    const stats = await getUserStats(user.id);
    expect(stats).toMatchObject({ total: 1, solved: 0, byBox: [] });
    expect(stats.solvedOverTime).toHaveLength(0);
    expect(stats.reviewAccuracy.total).toBe(0);

    const kept = await findUserProblemById(user.id, entry.id);
    expect(kept).toMatchObject({
      status: "attempting",
      solvedAt: null,
      leitnerBox: 0,
      nextReviewAt: null,
      lastReviewedAt: null,
      reviewCount: 0,
      notesMd: "Keep me",
    });
    expect(kept?.solutions).toHaveLength(1);
    expect(kept?.userProblemTags).toHaveLength(1);
  });

  it("does not touch other users", async () => {
    const user = await createTestUser();
    const other = await createTestUser();
    await seedReviewedEntry(user.id);
    await seedReviewedEntry(other.id);
    requireSession.mockResolvedValue({ user: { id: user.id } });

    await resetProgressAction();

    expect(await listKanbanProblems(other.id)).toHaveLength(1);
    const stats = await getUserStats(other.id);
    expect(stats).toMatchObject({ solved: 1 });
    expect(stats.reviewAccuracy.total).toBe(1);
  });
});
