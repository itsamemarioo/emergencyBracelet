interface BirthDateParts {
  day: number;
  month: number;
  year: number;
}

function parseBirthDate(value: string): BirthDateParts | null {
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const displayMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);

  if (!isoMatch && !displayMatch) {
    return null;
  }

  const year = Number(isoMatch?.[1] ?? displayMatch?.[3]);
  const month = Number(isoMatch?.[2] ?? displayMatch?.[2]);
  const day = Number(isoMatch?.[3] ?? displayMatch?.[1]);
  const daysInMonth = [
    31,
    year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];

  if (
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > (daysInMonth[month - 1] ?? 0)
  ) {
    return null;
  }

  return { day, month, year };
}

function isFutureDate({ day, month, year }: BirthDateParts): boolean {
  const today = new Date();
  const currentDate = [today.getFullYear(), today.getMonth() + 1, today.getDate()];
  const birthDate = [year, month, day];

  for (let index = 0; index < birthDate.length; index += 1) {
    if (birthDate[index] !== currentDate[index]) {
      return birthDate[index] > currentDate[index];
    }
  }

  return false;
}

export function birthDateToIso(value: string): string | null {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(value)) {
    return null;
  }

  const parts = parseBirthDate(value);
  if (!parts || isFutureDate(parts)) {
    return null;
  }

  const year = String(parts.year).padStart(4, "0");
  const month = String(parts.month).padStart(2, "0");
  const day = String(parts.day).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function calculateAge(birthDate: string): number {
  const parts = parseBirthDate(birthDate);
  if (!parts || isFutureDate(parts)) {
    return Number.NaN;
  }

  const today = new Date();
  const hasHadBirthdayThisYear =
    today.getMonth() + 1 > parts.month ||
    (today.getMonth() + 1 === parts.month && today.getDate() >= parts.day);

  return today.getFullYear() - parts.year - (hasHadBirthdayThisYear ? 0 : 1);
}
