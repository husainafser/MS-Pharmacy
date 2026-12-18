export type RedisConfig = {
  /** Undefined means Redis is turned off. Everything that uses Redis must work without it. */
  url: string | undefined;
};

export type RedisState = "disabled" | "ready" | "connecting" | "unreachable";
