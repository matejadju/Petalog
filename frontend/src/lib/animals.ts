import type { VaccinationStatus } from "./vaccinations";

export type Species = "DOG" | "CAT" | "RABBIT" | "HAMSTER" | "GUINEA_PIG" | "FERRET" | "BIRD";
export type Sex = "MALE" | "FEMALE" | "UNKNOWN";

export type Animal = {
  id: number;
  name: string;
  species: Species;
  breed: string | null;
  sex: Sex;
  dateOfBirth: string | null;
  age: { years: number; months: number } | null;
  microchipNumber: string | null;
  canDelete: boolean;
};

export type OwnedAnimal = Animal & {
  nextVaccination: {
    vaccine: { id: number; name: string };
    nextDueDate: string;
    status: VaccinationStatus;
  } | null;
};

export type AnimalSearchResult = {
  id: number;
  name: string;
  species: Species;
  breed: string | null;
  microchipNumber: string | null;
  owner: { id: number; firstName: string; lastName: string };
};

export function filterAnimalsByName(animals: readonly OwnedAnimal[], query: string) {
  const term = query.trim().toLowerCase();
  if (!term) return animals;

  return animals.filter((animal) => animal.name.toLowerCase().includes(term));
}

export const speciesLabels: Record<Species, string> = {
  DOG: "Pes",
  CAT: "Mačka",
  RABBIT: "Zajec",
  HAMSTER: "Hrček",
  GUINEA_PIG: "Morski prašiček",
  FERRET: "Dihur",
  BIRD: "Ptica",
};

export const sexLabels: Record<Sex, string> = {
  MALE: "Samec",
  FEMALE: "Samica",
  UNKNOWN: "Neznano",
};

// Slovene nouns have separate forms for 1, 2, 3-4 and all other counts, decided by the last two digits
export function pluralize(count: number, [one, two, few, many]: [string, string, string, string]) {
  const lastTwoDigits = count % 100;
  if (lastTwoDigits === 1) return `${count} ${one}`;
  if (lastTwoDigits === 2) return `${count} ${two}`;
  if (lastTwoDigits === 3 || lastTwoDigits === 4) return `${count} ${few}`;
  return `${count} ${many}`;
}

export function describeAnimal(animal: Animal) {
  return [
    speciesLabels[animal.species],
    animal.breed,
    sexLabels[animal.sex],
    animal.age && formatAge(animal.age),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function formatMonths(months: number) {
  return pluralize(months, ["mesec", "meseca", "meseci", "mesecev"]);
}

export function formatAge(age: Animal["age"]) {
  if (!age) return "Ni podatka";
  if (age.years > 0) return pluralize(age.years, ["leto", "leti", "leta", "let"]);
  if (age.months > 0) return formatMonths(age.months);
  return "Manj kot mesec";
}
