import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateLessonAiFeedback } from "@/lib/oge-ai.functions";
import { getLessonDetail } from "@/lib/oge-mvp-data";
import { loadMvpStateForUser } from "@/lib/oge-mvp-state.server";

export const answerValueSchema = z
  .string()
  .trim()
  .min(1, "Введите ответ")
  .max(200, "Ответ слишком длинный");

export const lessonSubmissionSchema = z.object({
  lessonId: z.string().trim().min(1).max(160),
  answers: z.record(z.string(), answerValueSchema),
});

// Kept for reference while historical OGE clients are retired; it is not a server endpoint.
async function historicalLessonCheck(data: z.infer<typeof lessonSubmissionSchema>, context: { userId: string }) {
    const state = await loadMvpStateForUser(context.userId, true);
    const detail = getLessonDetail(state, data.lessonId);

    if (!detail) {
      throw new Error("Lesson not found");
    }

    const expectedTaskIds = detail.practiceTasks.map((task) => task.id);
    const schema = z
      .object({
        lessonId: z.string(),
        answers: z.record(z.string(), answerValueSchema),
      })
      .superRefine((value, ctx) => {
        expectedTaskIds.forEach((taskId) => {
          if (!value.answers[taskId]) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Нужно ответить на все задания перед проверкой",
              path: ["answers", taskId],
            });
          }
        });
      });

    const parsed = schema.parse(data);
    const taskResults = detail.practiceTasks.map((task) => {
      const userAnswer = parsed.answers[task.id].trim();
      const isCorrect = normalize(userAnswer) === normalize(task.expectedAnswer);

      return {
        taskId: task.id,
        prompt: task.prompt,
        userAnswer,
        isCorrect,
        correctAnswer: task.expectedAnswer,
        explanation: task.explanation,
      };
    });

    const correctCount = taskResults.filter((item) => item.isCorrect).length;
    const scorePercent = Math.round((correctCount / taskResults.length) * 100);
    const aiFeedback = await generateLessonAiFeedback({
      data: {
        lessonId: detail.lesson.id,
        scorePercent,
        answers: taskResults,
      },
    });

    return {
      scorePercent,
      correctCount,
      total: taskResults.length,
      summary: aiFeedback.summary,
      taskResults,
      recommendations: {
        review: aiFeedback.recommendations.length
          ? aiFeedback.recommendations
          : scorePercent >= 80
            ? detail.recommendations.review.slice(0, 2)
            : detail.recommendations.review,
        extraTasks: aiFeedback.extraTasks.length ? aiFeedback.extraTasks : detail.recommendations.extraTasks,
        weakTopics: aiFeedback.weakTopics,
        difficulty: aiFeedback.difficulty,
      },
    };
}

// Stale clients cannot invoke the alternate checker or retrieve its answer keys.
export const checkLessonAnswers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(lessonSubmissionSchema)
  .handler(async (): Promise<Awaited<ReturnType<typeof historicalLessonCheck>>> => {
    throw new Error("Историческое занятие доступно только для просмотра.");
  });

function normalize(value: string) {
  return value.toLowerCase().replace(/\s+/g, " ").trim();
}
