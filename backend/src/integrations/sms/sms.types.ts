export type SendSmsInput = {
  /** International format, for example +919876543210. */
  to: string;
  message: string;
};

export type SendSmsResult = {
  id: string;
  provider: string;
};

/** The port. Every SMS vendor implements this and nothing else leaks out of its adapter. */
export interface SmsProvider {
  readonly name: string;
  send(input: SendSmsInput): Promise<SendSmsResult>;
}

export type SmsConfig = {
  provider: "console";
};
