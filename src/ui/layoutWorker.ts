import {
  computeWorldMapLayout,
  type WorldLayoutInput,
  type WorldMapLayoutResult
} from "./worldLayoutEngine";

export interface LayoutWorkerRequest {
  seq: number;
  input: WorldLayoutInput;
}

export interface LayoutWorkerResponse {
  seq: number;
  result: WorldMapLayoutResult;
}

self.onmessage = (event: MessageEvent<LayoutWorkerRequest>) => {
  const { seq, input } = event.data;
  const result = computeWorldMapLayout(input);
  const reply: LayoutWorkerResponse = { seq, result };
  self.postMessage(reply);
};
