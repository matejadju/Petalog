import type { McpServer } from "@modelcontextprotocol/server";
import { PetalogConfigurationError } from "../config.js";
import { PetalogClientError, type createPetalogClient } from "../petalog-client.js";
import { getLatestWeightInput, searchAnimalsInput } from "../tool-inputs.js";

function reportReadFailure(error: unknown) {
  if (error instanceof PetalogConfigurationError) {
    console.error(`configuration ${configurationDetail(error)}`);
    return "configuration";
  }
  if (error instanceof PetalogClientError && error.code === "network") {
    console.error(error.networkCode ? `network ${error.networkCode}` : "network");
    return "network";
  }
  if (error instanceof PetalogClientError && error.code === "timeout") {
    console.error("timeout");
    return "timeout";
  }
  if (error instanceof PetalogClientError &&
    (error.code === "authentication" || error.code === "authorization")) {
    console.error("authentication");
    return "authentication";
  }
  console.error("response_contract");
  return "response_contract";
}

function configurationDetail(error: PetalogConfigurationError) {
  return error.missingVariables.length > 0 ? error.missingVariables.join(" ") : error.reason;
}

async function readResult(read: () => Promise<Record<string, unknown>>, includeDiagnostic = false) {
  try {
    const data = await read();
    return {
      structuredContent: data,
      content: [{ type: "text" as const, text: JSON.stringify(data) }],
    };
  } catch (error) {
    const category = reportReadFailure(error);
    const text = error instanceof PetalogClientError
      ? error.message
      : "Podatkov iz Petaloga trenutno ni mogoče prebrati.";
    const content = [{ type: "text" as const, text }];
    if (includeDiagnostic || error instanceof PetalogConfigurationError) {
      content.push({ type: "text", text: `category: ${category}` });
    }
    if (error instanceof PetalogConfigurationError) {
      content.push({ type: "text", text: configurationDetail(error) });
    }
    return { isError: true, content };
  }
}

export function registerReadTools(server: McpServer, getClient: () => ReturnType<typeof createPetalogClient>) {
  server.registerTool("petalog_search_animals", {
    description: "Poišče živali po imenu, številki čipa ali imenu oziroma priimku lastnika.",
    inputSchema: searchAnimalsInput.extend({
      query: searchAnimalsInput.shape.query.describe("Iskalni niz z najmanj dvema znakoma po obrezovanju."),
    }),
    annotations: { readOnlyHint: true },
  }, ({ query }) => readResult(() => getClient().searchAnimals(query), true));

  server.registerTool("petalog_get_latest_weight", {
    description: "Prebere zadnjo meritev teže živali po datumu meritve, nato po času vnosa in ID-ju.",
    inputSchema: getLatestWeightInput.extend({
      animalId: getLatestWeightInput.shape.animalId.describe("Pozitivni celoštevilski ID živali iz iskanja."),
    }),
    annotations: { readOnlyHint: true },
  }, ({ animalId }) => readResult(() => getClient().getLatestWeight(animalId)));
}
