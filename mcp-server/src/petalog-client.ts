import { getSystemErrorMap } from "node:util";
import { z } from "zod";
import type { parseConfig } from "./config.js";
import { getLatestWeightInput, recordWeightInput, searchAnimalsInput } from "./tool-inputs.js";

const httpErrors = {
  400: ["validation", "Petalog je zavrnil neveljavne podatke."],
  401: ["authentication", "Prijava v Petalog ni uspela ali je seja potekla."],
  403: ["authorization", "Dostop zahteva aktivnega veterinarja."],
  404: ["not_found", "Žival ni bila najdena."],
  409: ["conflict", "Petalog je zaznal konflikt pri zahtevku."],
} as const;

type ErrorCode = (typeof httpErrors)[keyof typeof httpErrors][0]
  | "network" | "timeout" | "unexpected_response" | "write_outcome_unknown";
type RequestFailure = "network" | "timeout" | "unexpected_response";

const networkCodes = new Set([
  ...Array.from(getSystemErrorMap().values(), ([code]) => code),
  "ENOTFOUND",
  "UND_ERR_SOCKET",
]);

function getNetworkCode(error: unknown): string | undefined {
  // Node fetch wraps socket errors in a TypeError with a cause.
  for (const candidate of [error, error instanceof Error ? error.cause : undefined]) {
    if (typeof candidate !== "object" || candidate === null || !("code" in candidate)) continue;
    if (typeof candidate.code === "string" && networkCodes.has(candidate.code)) return candidate.code;
  }
}

export class PetalogClientError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly status?: number,
    public readonly reason?: RequestFailure,
    public readonly networkCode?: string,
  ) {
    super(message);
    this.name = "PetalogClientError";
  }
}

const userResponse = z.object({
  user: z.object({
    id: z.int().positive(),
    role: z.enum(["OWNER", "RECEPTIONIST", "VETERINARIAN", "ADMIN"]),
  }),
});
const searchResponse = z.object({
  animals: z.array(z.object({
    id: z.int().positive(),
    name: z.string(),
    species: z.enum(["DOG", "CAT", "RABBIT", "HAMSTER", "GUINEA_PIG", "FERRET", "BIRD"]),
    breed: z.string().nullable(),
  })),
});
const measurement = z.object({
  id: z.int().positive(),
  weightKg: z.string().regex(/^\d{1,10}\.\d{2}$/).refine((value) => /[1-9]/.test(value)),
  measuredOn: z.iso.date(),
});
const latestResponse = z.object({ measurement: measurement.nullable(), isOlderThan30Days: z.boolean() });
const createResponse = z.object({ measurement });

type Session = { cookie: string };
type RequestOptions = {
  session?: Session;
  body?: object;
  measurementWrite?: boolean;
};

function requestFailure(reason: RequestFailure, measurementWrite: boolean, status?: number, error?: unknown) {
  if (measurementWrite) {
    return new PetalogClientError(
      "write_outcome_unknown",
      "Izid zapisa ni znan. Pred ponovnim poskusom preverite obstoječe meritve.",
      status,
      reason,
    );
  }
  const messages = {
    network: "Povezava z lokalnim Petalog API-jem ni uspela.",
    timeout: "Lokalni Petalog API se ni odzval v predvidenem času.",
    unexpected_response: "Lokalni Petalog API je vrnil nepričakovan odgovor.",
  };
  return new PetalogClientError(
    reason, messages[reason], status, undefined, reason === "network" ? getNetworkCode(error) : undefined,
  );
}

function validate<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new PetalogClientError("validation", "Neveljavni argumenti za Petalog API.");
  }
  return result.data;
}

export function createPetalogClient(
  { apiOrigin, email, password, demoAnimalId }: ReturnType<typeof parseConfig>,
  { timeoutMs = 5_000 }: { timeoutMs?: number } = {},
) {
  let session: Session | undefined;
  let loginInFlight: Promise<Session> | undefined;
  const recordInput = recordWeightInput(demoAnimalId);

  async function request<T>(
    path: string,
    expectedStatus: number,
    schema: z.ZodType<T>,
    options: RequestOptions = {},
  ) {
    const url = new URL(path, apiOrigin);
    if (url.origin !== apiOrigin) {
      throw new PetalogClientError("validation", "Nedovoljen izvor Petalog API-ja.");
    }

    const signal = AbortSignal.timeout(timeoutMs);
    const headers = new Headers({ Accept: "application/json" });
    if (options.body) headers.set("Content-Type", "application/json");
    if (options.session) headers.set("Cookie", options.session.cookie);
    const isWrite = options.measurementWrite ?? false;

    let response: Response;
    try {
      response = await fetch(url, {
        method: options.body ? "POST" : "GET",
        body: options.body ? JSON.stringify(options.body) : undefined,
        headers,
        redirect: "error",
        signal,
      });
    } catch (error) {
      throw requestFailure(signal.aborted ? "timeout" : "network", isWrite, undefined, error);
    }

    if (response.status !== expectedStatus) {
      if (response.status === 401 && session === options.session) session = undefined;
      const error = httpErrors[response.status as keyof typeof httpErrors];
      await response.body?.cancel().catch(() => undefined);
      if (error) throw new PetalogClientError(error[0], error[1], response.status);
      throw requestFailure("unexpected_response", isWrite, response.status);
    }

    let json: unknown;
    try {
      json = await response.json();
    } catch (error) {
      const reason = signal.aborted ? "timeout" : error instanceof SyntaxError
        ? "unexpected_response" : "network";
      throw requestFailure(reason, isWrite, response.status, error);
    }
    const result = schema.safeParse(json);
    if (!result.success) throw requestFailure("unexpected_response", isWrite, response.status);
    return { data: result.data, headers: response.headers };
  }

  function requireVeterinarian(role: string) {
    if (role !== "VETERINARIAN") {
      throw new PetalogClientError("authorization", httpErrors[403][1], 403);
    }
  }

  async function login() {
    const { data, headers } = await request("/api/auth/login", 200, userResponse, {
      body: { email, password },
    });
    // Petalog accepts login only for active users.
    requireVeterinarian(data.user.role);
    const tokens = headers.getSetCookie().filter((cookie) => cookie.startsWith("token="));
    const cookie = tokens.length === 1 ? tokens[0].split(";", 1)[0] : "";
    if (!/^token=[\x21\x23-\x2b\x2d-\x3a\x3c-\x5b\x5d-\x7e]+$/.test(cookie)) {
      throw requestFailure("unexpected_response", false, 200);
    }
    session = { cookie };
    return session;
  }

  async function getSession() {
    if (session) return session;
    loginInFlight ??= login().finally(() => { loginInFlight = undefined; });
    return loginInFlight;
  }

  return {
    async getCurrentUser() {
      const currentSession = await getSession();
      const { data } = await request("/api/auth/me", 200, userResponse, { session: currentSession });
      if (data.user.role !== "VETERINARIAN" && session === currentSession) session = undefined;
      requireVeterinarian(data.user.role);
      return data;
    },
    async searchAnimals(query: string) {
      const input = validate(searchAnimalsInput, { query });
      const params = new URLSearchParams({ q: input.query });
      const { data } = await request(`/api/animals/search?${params}`, 200, searchResponse, {
        session: await getSession(),
      });
      return data;
    },
    async getLatestWeight(animalId: number) {
      const input = validate(getLatestWeightInput, { animalId });
      const { data } = await request(
        `/api/animals/${input.animalId}/weight-measurements/latest`, 200, latestResponse,
        { session: await getSession() },
      );
      return data;
    },
    async recordWeight(input: z.input<typeof recordInput>) {
      const { animalId, ...body } = validate(recordInput, input);
      const { data } = await request(
        `/api/animals/${animalId}/weight-measurements`, 201, createResponse,
        { session: await getSession(), body, measurementWrite: true },
      );
      return data;
    },
  };
}
