/** Error body sent by every route. `error` is the same string field the Next app has always used. */
export type ApiErrorBody = {
  error: string;
  code?: string;
};
