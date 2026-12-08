import { McpServer } from "@modelcontextprotocol/server";
import { parseConfig } from "./config.js";
import { createPetalogClient } from "./petalog-client.js";
import { registerWeightMeasurementsResource } from "./resources/weight-measurements.js";
import { registerReadTools } from "./tools/read-tools.js";
import { registerWriteTool } from "./tools/write-tool.js";

export function createServer(loadConfig = () => parseConfig(process.env)) {
  const server = new McpServer({
    name: "petalog-mcp-server",
    version: "0.1.0",
  });
  let client: ReturnType<typeof createPetalogClient> | undefined;
  let config: ReturnType<typeof parseConfig> | undefined;
  const getConfig = () => config ??= loadConfig();
  const getClient = () => client ??= createPetalogClient(getConfig());
  registerReadTools(server, getClient);
  registerWriteTool(server, getClient, getConfig);
  registerWeightMeasurementsResource(server);
  return server;
}
