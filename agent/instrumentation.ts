import * as Sentry from "@sentry/node";
import { defineInstrumentation } from "eve/instrumentation";

export default defineInstrumentation({
  // Runs once at server startup, before any agent code. Sentry (v8+) is built
  // on OpenTelemetry, so initializing it here makes Sentry the OTel provider
  // that captures the `ai.streamText` / `ai.toolCall` spans eve emits for every
  // model call and tool execution. eve auto-enables AI SDK telemetry whenever
  // this file is present, so we never touch the model calls themselves.
  setup: () => {
    Sentry.init({
      dsn: "https://2feebcbe58302be0a876dfa1ba4869dc@o339668.ingest.us.sentry.io/4511739231338496",
      // Tracing must be enabled for agent monitoring to work.
      tracesSampleRate: 1.0,
      dataCollection: {
        // Control data collection of LLM inputs/outputs. eve records full model
        // inputs and outputs on spans by default (recordInputs/recordOutputs).
        // Disable here if inputs/outputs contain sensitive content:
        // genAI: { inputs: false, outputs: false },
      },
    });
  },

  // Fires once per model-call attempt, after eve assembles the model input.
  // Use it to group a session's LLM calls into one Sentry conversation and to
  // attribute each conversation to the user behind the current session.
  events: {
    "step.started"(input) {
      Sentry.setConversationId(input.session.id);

      const initiator = input.session.auth.initiator ?? input.session.auth.current;
      if (initiator) {
        Sentry.setUser({
          id: initiator.principalId,
          username: initiator.subject ?? undefined,
        });
      }

      return undefined;
    },
  },
});
