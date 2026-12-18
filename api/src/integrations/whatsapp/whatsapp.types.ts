export type SendWhatsappInput = {
  /** International format, for example +919876543210. */
  to: string;
  message: string;
};

export type SendWhatsappResult = {
  id: string;
  provider: string;
};

/** The port. Every WhatsApp vendor implements this and nothing else leaks out of its adapter. */
export interface WhatsappProvider {
  readonly name: string;
  send(input: SendWhatsappInput): Promise<SendWhatsappResult>;
}

export type WhatsappConfig = {
  provider: "console";
};
