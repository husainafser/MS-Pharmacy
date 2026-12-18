export type SendEmailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type SendEmailResult = {
  id: string;
  provider: string;
};

/** The port. Every email vendor implements this and nothing else leaks out of its adapter. */
export interface EmailProvider {
  readonly name: string;
  send(input: SendEmailInput): Promise<SendEmailResult>;
}

export type EmailConfig = {
  provider: "console";
};
