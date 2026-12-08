import { Prisma, PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcrypt";
import { registerSchema } from "../src/modules/auth/auth.schemas.js";
import { createStaffSchema } from "../src/modules/users/users.schemas.js";
import { DemoError, localDatabaseUrl } from "./mcp-demo-safety.js";

const veterinarian = {
  id: 8,
  email: "mcp-demo-vet@petalog.test",
  role: Role.VETERINARIAN,
  isActive: true,
};

const owner = {
  id: 9,
  email: "mcp-demo-owner@petalog.test",
  role: Role.OWNER,
  isActive: true,
};

async function main() {
  if (process.argv.length !== 2) {
    throw new DemoError("Skripto zaženi brez argumentov.");
  }

  const datasourceUrl = localDatabaseUrl();
  const vetPassword = createStaffSchema.shape.password.safeParse(
    process.env.PETALOG_DEMO_VET_PASSWORD,
  );
  const ownerPassword = registerSchema.shape.password.safeParse(
    process.env.PETALOG_DEMO_OWNER_PASSWORD,
  );
  if (!vetPassword.success || !ownerPassword.success) {
    throw new DemoError("Nastavi obe demonstracijski gesli (vsaj 8 znakov in največ 72 bajtov).");
  }
  if (vetPassword.data === ownerPassword.data) {
    throw new DemoError("Uporabi različni demonstracijski gesli.");
  }

  const [vetHash, ownerHash] = await Promise.all([
    bcrypt.hash(vetPassword.data, 10),
    bcrypt.hash(ownerPassword.data, 10),
  ]);

  const prisma = new PrismaClient({ datasourceUrl });
  try {
    await prisma.$transaction(
      async (tx) => {
        const vetMatch = await tx.user.findUnique({
          where: veterinarian,
          select: { id: true },
        });
        const ownerMatch = await tx.user.findUnique({
          where: owner,
          select: { id: true },
        });
        const animal = await tx.animal.findUnique({
          where: {
            id: 14,
            ownerId: owner.id,
            name: "Luna MCP Demo",
            microchipNumber: "999000000003008",
          },
          select: { id: true },
        });
        if (!vetMatch || !ownerMatch || !animal) {
          throw new DemoError(
            "Demonstracijska računa ali žival se ne ujemajo s pričakovanimi podatki.",
          );
        }

        await tx.user.update({
          where: veterinarian,
          data: { passwordHash: vetHash },
          select: { id: true },
        });
        await tx.user.update({
          where: owner,
          data: { passwordHash: ownerHash },
          select: { id: true },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    console.log(
      JSON.stringify({
        status: "ponastavljeno",
        vetId: veterinarian.id,
        ownerId: owner.id,
        animalId: 14,
      }),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    error instanceof DemoError ? error.message : "Ponastavitev demonstracijskih gesel ni uspela.",
  );
  process.exitCode = 1;
});
