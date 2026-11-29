
import { describe, expect, it } from "vitest";
import { registerSchema, loginSchema } from "../auth/schemas";
import { filterAnimalsByName, formatAge, pluralize, type OwnedAnimal } from "./animals";
import { formatAllergy } from "./allergies";

const validUser = {
  firstName: "Ana",
  lastName: "Horvat",
  email: "ana@example.com",
  password: "Geslo12345",
};

describe("US-01: Registracija uporabnika", () => {
  it("sprejme veljavne podatke", () => {
    expect(registerSchema.safeParse(validUser).success).toBe(true);
  });

  it("zavrne prazno ime", () => {
    expect(
      registerSchema.safeParse({ ...validUser, firstName: "" }).success
    ).toBe(false);
  });

  it("zavrne prazen priimek", () => {
    expect(
      registerSchema.safeParse({ ...validUser, lastName: "" }).success
    ).toBe(false);
  });

  it("zavrne neveljaven e-postni naslov", () => {
    expect(
      registerSchema.safeParse({ ...validUser, email: "napacno" }).success
    ).toBe(false);
  });

  it("zavrne prekratko geslo", () => {
    expect(
      registerSchema.safeParse({ ...validUser, password: "123" }).success
    ).toBe(false);
  });
});

describe("US-01: Prijava uporabnika", () => {
  it("sprejme veljavne prijavne podatke", () => {
    expect(
      loginSchema.safeParse({
        email: "ana@example.com",
        password: "Geslo12345",
      }).success
    ).toBe(true);
  });

  it("zavrne prazen e-postni naslov", () => {
    expect(
      loginSchema.safeParse({
        email: "",
        password: "Geslo12345",
      }).success
    ).toBe(false);
  });

  it("zavrne prazno geslo", () => {
    expect(
      loginSchema.safeParse({
        email: "ana@example.com",
        password: "",
      }).success
    ).toBe(false);
  });
});

describe("US-03: Prikaz podatkov zivaji", () => {
  const forms: [string, string, string, string] = [
    "mesec",
    "meseca",
    "meseci",
    "mesecev",
  ];

  it("pravilno izpise en mesec", () => {
    expect(pluralize(1, forms)).toBe("1 mesec");
  });

  it("pravilno izpise dva meseca", () => {
    expect(pluralize(2, forms)).toBe("2 meseca");
  });

  it("pravilno izpise tri mesece", () => {
    expect(pluralize(3, forms)).toBe("3 meseci");
  });

  it("pravilno izpise pet mesecev", () => {
    expect(pluralize(5, forms)).toBe("5 mesecev");
  });

  it("ob manjkajoci starosti izpise Ni podatka", () => {
    expect(formatAge(null)).toBe("Ni podatka");
  });
});

describe("Iskanje lastnikovih živali po imenu", () => {
  function animal(id: number, name: string): OwnedAnimal {
    return {
      id,
      name,
      species: "DOG",
      breed: null,
      sex: "UNKNOWN",
      dateOfBirth: null,
      age: null,
      microchipNumber: null,
      canDelete: true,
      nextVaccination: null,
    };
  }

  const animals = [animal(11, "Bela"), animal(12, "Luna"), animal(13, "Lunko")];

  it("najde del imena brez razlikovanja velikosti črk in obreže robne presledke", () => {
    expect(filterAnimalsByName(animals, "  UN  ")).toEqual([animals[1], animals[2]]);
  });

  it("išče že z enim znakom", () => {
    expect(filterAnimalsByName(animals, "e")).toEqual([animals[0]]);
  });

  it.each(["", "   "])("za prazen obrezan vnos (%j) ohrani seznam", (query) => {
    expect(filterAnimalsByName(animals, query)).toEqual(animals);
  });

  it("vrne prazen seznam brez ujemanja ali brez naloženih živali", () => {
    expect(filterAnimalsByName(animals, "Rex")).toEqual([]);
    expect(filterAnimalsByName([], "Luna")).toEqual([]);
  });

  it("ohrani vse zadetke z enakim imenom in njihov vrstni red", () => {
    const sameName = [animal(14, "Luna"), animals[0], animals[1]];
    expect(filterAnimalsByName(sameName, "luna").map(({ id }) => id)).toEqual([14, 12]);
  });

  it("upošteva diakritiko in notranje presledke", () => {
    const names = [animal(15, "Črna  Pika"), animal(16, "Crna Pika")];
    expect(filterAnimalsByName(names, "črna  pika")).toEqual([names[0]]);
    expect(filterAnimalsByName(names, "crna")).toEqual([names[1]]);
    expect(filterAnimalsByName(names, "črna pika")).toEqual([]);
  });
});

describe("US-06: Prikaz alergij", () => {
  it("prikaze alergen brez opisa", () => {
    expect(
      formatAllergy({
        id: 1,
        allergen: "Penicilin",
        description: null,
      })
    ).toBe("Penicilin");
  });

  it("prikaze alergen z opisom", () => {
    expect(
      formatAllergy({
        id: 1,
        allergen: "Penicilin",
        description: "Izpuščaj",
      })
    ).toBe("Penicilin – Izpuščaj");
  });
});
