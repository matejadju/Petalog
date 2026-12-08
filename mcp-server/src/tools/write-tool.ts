import type { McpServer } from "@modelcontextprotocol/server";
import type { parseConfig } from "../config.js";
import { PetalogClientError, type createPetalogClient } from "../petalog-client.js";
import { recordWeightInput, weightMeasurementInput } from "../tool-inputs.js";

type PetalogClient = ReturnType<typeof createPetalogClient>;
type WriteResponse = Awaited<ReturnType<PetalogClient["recordWeight"]>>;
const writes = new Map<string, Promise<WriteResponse>>();

function writeError(text: string) {
  return { isError: true, content: [{ type: "text" as const, text }] };
}

export function registerWriteTool(
  server: McpServer,
  getClient: () => PetalogClient,
  getConfig: () => ReturnType<typeof parseConfig>,
) {
  const schema = weightMeasurementInput();
  server.registerTool("petalog_record_weight", {
    description: "Zabeleži eno meritev teže demonstracijske živali in spremeni podatke v Petalogu. Pred zapisom je potrebna potrditev uporabnika v gostitelju.",
    inputSchema: schema.extend({
      animalId: schema.shape.animalId.describe("Pozitivni ID konfigurirane demonstracijske živali."),
      weightKg: schema.shape.weightKg.describe("Pozitiven decimalni niz v kilogramih z največ dvema decimalkama."),
      measuredOn: schema.shape.measuredOn.describe("Datum meritve v obliki YYYY-MM-DD po času ambulante."),
    }),
    annotations: { readOnlyHint: false },
  }, async (input) => {
    try {
      const { demoAnimalId, apiOrigin } = getConfig();
      const validated = recordWeightInput(demoAnimalId).safeParse(input);
      if (!validated.success) return writeError("Neveljavna meritev za demonstracijsko žival.");

      const { animalId, measuredOn, weightKg } = validated.data;
      const [whole, fraction = ""] = weightKg.split(".");
      const normalizedWeight = `${Number(whole)}.${fraction.padEnd(2, "0")}`;
      const key = JSON.stringify([apiOrigin, animalId, measuredOn, normalizedWeight]);
      let write = writes.get(key);
      if (!write) {
        const client = getClient();
        // Defer sending until the shared promise is reserved in this process.
        write = Promise.resolve().then(() => client.recordWeight(validated.data)).catch((error: unknown) => {
          if (error instanceof PetalogClientError && error.code !== "write_outcome_unknown") {
            writes.delete(key);
          }
          throw error;
        });
        writes.set(key, write);
      }

      const data = await write;
      return {
        structuredContent: data,
        content: [{ type: "text" as const, text: JSON.stringify(data) }],
      };
    } catch (error) {
      return writeError(error instanceof PetalogClientError
        ? error.message
        : "Zapisa meritve trenutno ni mogoče potrditi. Pred ponovnim poskusom preverite obstoječe meritve.");
    }
  });
}
