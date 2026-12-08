import { Prisma, PrismaClient, Role, Sex, Species } from "@prisma/client";
import bcrypt from "bcrypt";
import { animalSchema } from "../src/modules/animals/animals.schemas.js";
import { registerSchema } from "../src/modules/auth/auth.schemas.js";
import { createStaffSchema } from "../src/modules/users/users.schemas.js";
import { DemoError, localDatabaseUrl } from "./mcp-demo-safety.js";

async function main() {
  const [mode, ...extra] = process.argv.slice(2);
  if ((mode !== "--create" && mode !== "--verify") || extra.length) {
    throw new DemoError("Podaj natanko en način: --create ali --verify.");
  }

  const veterinarian = createStaffSchema.safeParse({
    firstName: "Agent",
    lastName: "Petalog MCP Demo",
    email: "mcp-demo-vet@petalog.test",
    password: process.env.PETALOG_DEMO_VET_PASSWORD,
    role: Role.VETERINARIAN,
  });
  const owner = registerSchema.safeParse({
    firstName: "Lastnik",
    lastName: "Petalog MCP Demo",
    email: "mcp-demo-owner@petalog.test",
    password: process.env.PETALOG_DEMO_OWNER_PASSWORD,
  });
  if (!veterinarian.success || !owner.success) {
    throw new DemoError("Nastavi obe demonstracijski gesli (vsaj 8 znakov in največ 72 bajtov).");
  }
  const { password: vetPassword, ...vetProfile } = veterinarian.data;
  const { password: ownerPassword, ...ownerFields } = owner.data;
  if (vetPassword === ownerPassword) throw new DemoError("Uporabi različni demonstracijski gesli.");
  const ownerProfile = { ...ownerFields, role: Role.OWNER };
  const microchipNumber = "999000000003008";
  const animalInput = animalSchema.parse({
    name: "Luna MCP Demo",
    species: Species.DOG,
    sex: Sex.FEMALE,
    microchipNumber,
  });
  const animalData = { ...animalInput, dateOfBirth: null };
  const prisma = new PrismaClient({ datasourceUrl: localDatabaseUrl() });

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const users = await tx.user.findMany({
          where: { email: { in: [vetProfile.email, ownerProfile.email], mode: "insensitive" } },
        });
        const animal = await tx.animal.findUnique({
          where: { microchipNumber },
        });

        if (users.length === 0 && !animal) {
          if (mode === "--verify") throw new DemoError("Demonstracijski podatki še ne obstajajo.");
          const [vetHash, ownerHash] = await Promise.all([
            bcrypt.hash(vetPassword, 10),
            bcrypt.hash(ownerPassword, 10),
          ]);
          const vet = await tx.user.create({ data: { ...vetProfile, passwordHash: vetHash } });
          const owner = await tx.user.create({
            data: { ...ownerProfile, passwordHash: ownerHash },
          });
          const created = await tx.animal.create({ data: { ...animalData, ownerId: owner.id } });
          return { status: "ustvarjeno", vetId: vet.id, ownerId: owner.id, animalId: created.id };
        }

        const vet = users.find(({ email }) => email === vetProfile.email);
        const owner = users.find(({ email }) => email === ownerProfile.email);
        if (
          users.length !== 2 ||
          !vet ||
          !matchesProfile(vet, vetProfile) ||
          !owner ||
          !matchesProfile(owner, ownerProfile) ||
          !animal ||
          animal.ownerId !== owner.id ||
          animal.name !== animalData.name ||
          animal.species !== animalData.species ||
          animal.sex !== animalData.sex ||
          animal.breed !== animalData.breed ||
          animal.dateOfBirth !== animalData.dateOfBirth ||
          !(await bcrypt.compare(vetPassword, vet.passwordHash)) ||
          !(await bcrypt.compare(ownerPassword, owner.passwordHash))
        ) {
          throw new DemoError(
            "Konflikt demonstracijskih podatkov ali neujemanje gesel. Preveri namen obstoječih zapisov.",
          );
        }
        return { status: "preverjeno", vetId: vet.id, ownerId: owner.id, animalId: animal.id };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    console.log(JSON.stringify(result));
  } finally {
    await prisma.$disconnect();
  }
}

function matchesProfile(
  user: { firstName: string; lastName: string; role: Role; isActive: boolean },
  profile: { firstName: string; lastName: string; role: Role },
) {
  return (
    user.isActive &&
    user.role === profile.role &&
    user.firstName === profile.firstName &&
    user.lastName === profile.lastName
  );
}

main().catch((error: unknown) => {
  console.error(
    error instanceof DemoError
      ? error.message
      : "Priprava demonstracijskih podatkov ni uspela. Preveri lokalno bazo ali ponovi zagon po sočasnem zagonu.",
  );
  process.exitCode = 1;
});
