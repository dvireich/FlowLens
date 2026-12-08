import type { AskStage, DeepQuestionResponse } from "./types.js";

/** Asked for in `Accept`, `/api/ask` answers as JSON lines: each stage as it starts, then the answer. */
export const ASK_STREAM_TYPE = "application/x-ndjson";

/** One line of that answer. */
export type AskStreamLine =
  | ({ type: "stage" } & AskStage)
  | ({ type: "answer" } & DeepQuestionResponse)
  | { type: "error"; message: string };
