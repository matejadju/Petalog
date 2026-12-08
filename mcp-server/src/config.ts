import { z } from "zod";

const defaultApiOrigin = "http://127.0.0.1:3000";
const loopbackOrigin = /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::[1-9]\d{0,4})?$/;

const configVariables = [
  "PETALOG_API_URL",
  "PETALOG_MCP_EMAIL",
  "PETALOG_MCP_PASSWORD",
  "PETALOG_DEMO_ANIMAL_ID",
] as const;

const invalidReasons = {
  PETALOG_API_URL: "invalid_api_origin",
  PETALOG_MCP_EMAIL: "invalid_email",
  PETALOG_MCP_PASSWORD: "invalid_password",
  PETALOG_DEMO_ANIMAL_ID: "invalid_animal_id",
} as const;

export class PetalogConfigurationError extends Error {
  constructor(
    message: string,
    public readonly missingVariables: readonly (typeof configVariables)[number][] = [],
    public readonly reason: (typeof invalidReasons)[keyof typeof invalidReasons] = "invalid_api_origin",
  ) {
    super(message);
    this.name = "PetalogConfigurationError";
  }
}

export function parseConfig(
  env: Readonly<Record<string, string | undefined>>,
  { testApiOrigin }: { testApiOrigin?: string } = {},
) {
  if (
    testApiOrigin !== undefined &&
    (!loopbackOrigin.test(testApiOrigin) || URL.parse(testApiOrigin)?.origin !== testApiOrigin)
  ) {
    throw new PetalogConfigurationError("Testni izvor API-ja mora biti kanoničen lokalni HTTP izvor.");
  }

  const allowedOrigin = testApiOrigin ?? defaultApiOrigin;
  const schema = z.object({
    PETALOG_API_URL: z.string().refine(
      (value) => value === allowedOrigin || value === `${allowedOrigin}/`,
    ),
    PETALOG_MCP_EMAIL: z.string().trim().pipe(z.email()),
    PETALOG_MCP_PASSWORD: z.string().min(1),
    PETALOG_DEMO_ANIMAL_ID: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().positive()),
  });

  const result = schema.safeParse(env);
  if (!result.success) {
    const fields = new Set(result.error.issues.map((issue) => issue.path[0]));
    throw new PetalogConfigurationError(
      `Manjkajoča ali neveljavna konfiguracija MCP: ${[...fields].join(", ")}.`,
      configVariables.filter((name) => env[name] === undefined || env[name] === ""),
      invalidReasons[configVariables.find((name) => fields.has(name)) ?? "PETALOG_API_URL"],
    );
  }

  return {
    apiOrigin: allowedOrigin,
    email: result.data.PETALOG_MCP_EMAIL,
    password: result.data.PETALOG_MCP_PASSWORD,
    demoAnimalId: result.data.PETALOG_DEMO_ANIMAL_ID,
  };
}
