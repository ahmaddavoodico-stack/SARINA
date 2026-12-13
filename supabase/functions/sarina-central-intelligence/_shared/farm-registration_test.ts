import { mergeConversationFlow, sanitizeJourneyState } from "./farm-registration.ts";

Deno.test("journey state keeps only bounded, supported fields", () => {
  const state = sanitizeJourneyState({
    summary: "Farm profile is being built.",
    active_goal: "Improve fruit quality",
    turns_since_report: 4,
    open_loops: ["water quality", "soil drainage", "soil drainage"],
    interest_signals: [
      { topic: "market", evidence: "I want to explore selling dates", strength: "strong", observation_count: 2 },
      { topic: "", evidence: "missing topic", strength: "strong" },
    ],
    hidden_instruction: "must not survive",
  });
  if (state.summary !== "Farm profile is being built.") throw new Error("summary was not preserved");
  if (state.turns_since_report !== 4) throw new Error("report counter was not preserved");
  if (state.hidden_instruction !== undefined) throw new Error("unsupported field survived sanitization");
  const loops = state.open_loops as string[];
  if (loops.length !== 2 || loops[0] !== "water quality") throw new Error("open loops were not normalized");
  const interests = state.interest_signals as Array<Record<string, unknown>>;
  if (interests.length !== 1 || interests[0].topic !== "market") throw new Error("invalid interest signal survived");
});

Deno.test("conversation flow merges new journey insight without losing prior progress", () => {
  const merged = mergeConversationFlow(
    {
      current_section: "farm_basics",
      completed_steps: ["farm_basics"],
      journey_state: {
        active_goal: "Improve date quality",
        interest_signals: [
          { topic: "market", evidence: "I want to explore selling dates", strength: "strong", observation_count: 1 },
        ],
        open_loops: ["water quality"],
        turns_since_report: 3,
      },
    },
    {
      current_section: "productivity",
      completed_steps: ["productivity"],
      journey_state: {
        current_priority: "Understand irrigation history",
        interest_signals: [
          { topic: "market", evidence: "I prefer to focus on better date prices", strength: "strong", observation_count: 1 },
        ],
        open_loops: ["irrigation history"],
        turns_since_report: 4,
      },
    },
  );
  const completed = merged.completed_steps as string[];
  if (!completed.includes("farm_basics") || !completed.includes("productivity")) {
    throw new Error("completed journey steps were lost");
  }
  const state = merged.journey_state as Record<string, unknown>;
  if (state.active_goal !== "Improve date quality") throw new Error("active goal was lost");
  if (state.current_priority !== "Understand irrigation history") throw new Error("current priority was not updated");
  if (state.turns_since_report !== 4) throw new Error("report counter was not updated");
  const interests = state.interest_signals as Array<Record<string, unknown>>;
  if (interests.length !== 1 || interests[0].observation_count !== 2) {
    throw new Error("repeated interest evidence was not accumulated");
  }
  const loops = state.open_loops as string[];
  if (loops.length !== 1 || loops[0] !== "irrigation history") throw new Error("open loops were not replaced");
});
