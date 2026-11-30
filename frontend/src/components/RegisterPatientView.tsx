"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  UserRoundPlus,
} from "lucide-react";
import type { Gender, NewPatientData, PatientLocation } from "@/types/medical";

interface RegisterPatientViewProps {
  onBack: () => void;
  onRegister: (patient: NewPatientData) => void;
}

interface RegistrationFormValues {
  name: string;
  age: string;
  heightCm: string;
  weightKg: string;
  braceletId: string;
  shelterNumber: string;
}

const genders: Gender[] = ["Female", "Male", "Other"];
const campZones: PatientLocation[] = [
  "Zone A",
  "Zone B",
  "Zone C",
  "Zone D",
];

export function RegisterPatientView({
  onBack,
  onRegister,
}: RegisterPatientViewProps) {
  const [values, setValues] = useState<RegistrationFormValues>({
    name: "",
    age: "",
    heightCm: "",
    weightKg: "",
    braceletId: "",
    shelterNumber: "",
  });
  const [gender, setGender] = useState<Gender | null>(null);
  const [campZone, setCampZone] = useState<PatientLocation>("Zone A");
  const [isGenderMenuOpen, setIsGenderMenuOpen] = useState(false);
  const [error, setError] = useState("");
  const genderMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isGenderMenuOpen) {
      return;
    }

    function closeMenuOnOutsideClick(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !genderMenuRef.current?.contains(event.target)
      ) {
        setIsGenderMenuOpen(false);
      }
    }

    window.addEventListener("pointerdown", closeMenuOnOutsideClick);
    return () =>
      window.removeEventListener("pointerdown", closeMenuOnOutsideClick);
  }, [isGenderMenuOpen]);

  function updateField(field: keyof RegistrationFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");

    const name = values.name.trim();
    const ageInput = values.age.trim();
    const heightInput = values.heightCm.trim();
    const weightInput = values.weightKg.trim();
    const braceletId = values.braceletId.trim();
    const shelterNumber = values.shelterNumber.trim();

    if (
      !name ||
      !ageInput ||
      !heightInput ||
      !weightInput ||
      !campZone ||
      !braceletId ||
      !shelterNumber
    ) {
      setError("Please complete all required fields before registering.");
      return;
    }

    const age = Number(ageInput);
    const heightCm = Number(heightInput);
    const weightKg = Number(weightInput);

    if (
      !Number.isInteger(age) ||
      age < 0 ||
      age > 120 ||
      !Number.isFinite(heightCm) ||
      heightCm < 30 ||
      heightCm > 250 ||
      !Number.isFinite(weightKg) ||
      weightKg < 1 ||
      weightKg > 500
    ) {
      setError("Check the age, height, and weight values and try again.");
      return;
    }

    try {
      onRegister({
        name,
        age,
        heightCm,
        weightKg,
        gender,
        campZone,
        braceletId,
        shelterNumber,
      });
    } catch (registrationError) {
      setError(
        registrationError instanceof Error
          ? registrationError.message
          : "The patient could not be registered. Please try again.",
      );
    }
  }

  const inputClassName =
    "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20";
  const labelClassName = "block text-sm font-semibold text-slate-700";

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 md:px-8 md:py-12">
      <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
        <button
          className="mb-6 inline-flex items-center gap-2 rounded-lg py-2 text-sm font-semibold text-teal-800 transition-colors hover:text-teal-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          onClick={onBack}
          type="button"
        >
          <ArrowLeft size={17} aria-hidden="true" />
          Back to Live Triage
        </button>

        <header className="mb-7">
          <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-teal-50 text-teal-800">
            <UserRoundPlus size={22} aria-hidden="true" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl">
            Register New Patient
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Assign a wearable wristband and log initial camp details.
          </p>
        </header>

        <form
          className="grid grid-cols-1 gap-4 md:grid-cols-2"
          noValidate
          onSubmit={handleSubmit}
        >
          <div>
            <label className={labelClassName} htmlFor="patient-name">
              Full Name{" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </label>
            <input
              autoComplete="name"
              className={inputClassName}
              id="patient-name"
              maxLength={100}
              onChange={(event) => updateField("name", event.target.value)}
              placeholder="Enter patient's full name"
              required
              value={values.name}
            />
          </div>

          <div>
            <label className={labelClassName} htmlFor="patient-age">
              Age (years){" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </label>
            <input
              className={inputClassName}
              id="patient-age"
              max="120"
              min="0"
              onChange={(event) => updateField("age", event.target.value)}
              required
              step="1"
              type="number"
              value={values.age}
            />
          </div>

          <div>
            <label className={labelClassName} htmlFor="patient-height">
              Height (cm){" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </label>
            <input
              className={inputClassName}
              id="patient-height"
              max="250"
              min="30"
              onChange={(event) => updateField("heightCm", event.target.value)}
              required
              step="any"
              type="number"
              value={values.heightCm}
            />
          </div>

          <div>
            <label className={labelClassName} htmlFor="patient-weight">
              Weight (kg){" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </label>
            <input
              className={inputClassName}
              id="patient-weight"
              max="500"
              min="1"
              onChange={(event) => updateField("weightKg", event.target.value)}
              required
              step="any"
              type="number"
              value={values.weightKg}
            />
          </div>

          <div className="relative" ref={genderMenuRef}>
            <span className={labelClassName} id="patient-gender-label">
              Gender{" "}
              <span className="font-normal text-slate-500">
                (Optional)
              </span>
            </span>
            <button
              aria-controls="patient-gender-options"
              aria-expanded={isGenderMenuOpen}
              aria-haspopup="listbox"
              aria-labelledby="patient-gender-label"
              className="mt-1.5 flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-left text-sm text-slate-800 transition-colors hover:border-slate-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              onClick={() => setIsGenderMenuOpen((open) => !open)}
              type="button"
            >
              <span className={gender ? "text-slate-900" : "text-slate-400"}>
                {gender ?? "Select gender"}
              </span>
              <ChevronDown
                className={`text-slate-500 transition-transform ${isGenderMenuOpen ? "rotate-180" : ""}`}
                size={17}
                aria-hidden="true"
              />
            </button>

            {isGenderMenuOpen && (
              <div
                className="absolute z-10 mt-2 w-full rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
                id="patient-gender-options"
                role="listbox"
                aria-labelledby="patient-gender-label"
              >
                {genders.map((option) => (
                  <button
                    aria-selected={gender === option}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 transition-colors hover:bg-teal-50 hover:text-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700"
                    key={option}
                    onClick={() => {
                      setGender(option);
                      setIsGenderMenuOpen(false);
                    }}
                    role="option"
                    type="button"
                  >
                    {option}
                    {gender === option && (
                      <Check
                        size={17}
                        className="text-teal-700"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <fieldset aria-required="true">
            <legend className={labelClassName}>
              Camp ID / Zone{" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {campZones.map((zone) => (
                <button
                  aria-pressed={campZone === zone}
                  className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 ${
                    campZone === zone
                      ? "border-teal-700 bg-teal-50 text-teal-900"
                      : "border-slate-300 bg-white text-slate-700 hover:border-teal-300 hover:bg-slate-50"
                  }`}
                  key={zone}
                  onClick={() => setCampZone(zone)}
                  type="button"
                >
                  {zone}
                </button>
              ))}
            </div>
          </fieldset>

          <div>
            <label className={labelClassName} htmlFor="patient-bracelet">
              Bracelet ID{" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </label>
            <input
              autoComplete="off"
              className={inputClassName}
              id="patient-bracelet"
              maxLength={40}
              onChange={(event) =>
                updateField("braceletId", event.target.value)
              }
              placeholder="e.g., CF-106"
              required
              value={values.braceletId}
            />
          </div>

          <div>
            <label className={labelClassName} htmlFor="patient-shelter">
              Shelter Number{" "}
              <span aria-hidden="true" className="text-red-600">
                *
              </span>
            </label>
            <input
              autoComplete="off"
              className={inputClassName}
              id="patient-shelter"
              maxLength={40}
              onChange={(event) =>
                updateField("shelterNumber", event.target.value)
              }
              placeholder="e.g., S-12"
              required
              value={values.shelterNumber}
            />
          </div>

          {error && (
            <p
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 md:col-span-2"
              role="alert"
            >
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-6 md:col-span-2">
            <button
              className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
              type="submit"
            >
              Register
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
