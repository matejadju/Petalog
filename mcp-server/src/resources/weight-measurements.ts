import type { McpServer } from "@modelcontextprotocol/server";

const uri = "petalog://model/weight-measurements";
const mimeType = "text/markdown";
const text = `# Petalog – meritve teže

- \`Animal.ownerId\` kaže na \`User.id\` lastnika. En lastnik ima lahko več živali.
- \`WeightMeasurement.animalId\` kaže na \`Animal.id\`. Rezultat iskanja vrne ta ID v polju \`id\`; uporabi ga kot \`animalId\`.
- \`WeightMeasurement.recordedById\` kaže na \`User.id\` prijavljenega avtorja vnosa.
- \`weightKg\` je v bazi \`Decimal(12,2)\`. REST vrne decimalni niz z dvema mestoma za piko.
- \`measuredOn\` je koledarski datum (\`Date\` v bazi, \`YYYY-MM-DD\` v REST). \`createdAt\` je strežniški čas vnosa s časovnim pasom.
- Zadnja meritev je prva po padajočem vrstnem redu \`measuredOn\`, \`createdAt\`, \`id\`. Zgodovina uporablja naraščajoči vrstni red istih ključev.
- Iskanje je dovoljeno vlogama \`RECEPTIONIST\` in \`VETERINARIAN\`. Branje in zapis meritev prek REST sta dovoljena vlogi \`VETERINARIAN\`. Vlogi \`OWNER\` in \`ADMIN\` nimata dostopa do teh poti. Petalog MCP uporablja namenski veterinarski račun.
- \`measurement: null\` pomeni, da žival še nima meritev. \`isOlderThan30Days\` je \`true\` pri več kot 30 koledarskih dneh po času ambulante (\`Europe/Ljubljana\`). Brez meritve je \`false\`.
`;

export function registerWeightMeasurementsResource(server: McpServer) {
  server.registerResource("weight-measurements", uri, {
    title: "Podatkovni model meritev teže",
    description: "Relacije, tipi podatkov in dovoljenja za meritve teže v Petalogu.",
    mimeType,
  }, () => ({ contents: [{ uri, mimeType, text }] }));
}
