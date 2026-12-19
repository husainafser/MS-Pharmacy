export type ImportTemplateFile = {
  filename: string;
  contentType: string;
  /** CSV text with a UTF-8 byte order mark, so Excel opens it correctly. */
  content: string;
};
