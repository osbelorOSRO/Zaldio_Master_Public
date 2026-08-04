export const SIGNAL_CLASSIFICATION_GATEWAY = Symbol(
  'SIGNAL_CLASSIFICATION_GATEWAY',
);

export type SignalClassificationHistoryItem = {
  session_id: string;
  direction: string;
  event_kind: string;
  content_text: string | null;
  occurred_at: string;
};

export type SignalClassificationRequest = {
  sessionId: string;
  eventKind: string;
  isEcho: boolean;
  history: SignalClassificationHistoryItem[];
};

export type SignalClassificationResult = {
  hasSignal: boolean;
  signalType?: string | null;
  polarity?: string | null;
  delta?: number | string | null;
  reason?: string | null;
  confidence?: number | null;
  userText?: string | null;
};

export interface ISignalClassificationGateway {
  classify(
    input: SignalClassificationRequest,
  ): Promise<SignalClassificationResult>;
}
