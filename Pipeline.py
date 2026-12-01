
#Reads the bracelet readings and gives every wearer a Green, Yellow or Red
#status with a reason. Run this file. It makes fake data first if needed.

import bisect
import csv
import os
from datetime import datetime, timedelta

import fake_data
import simple_check

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
READINGS_FILE = os.path.join(BASE_DIR, "fake_readings.csv")
STATUS_FILE = os.path.join(BASE_DIR, "status_changes.csv")
PROFILES_FILE = os.path.join(BASE_DIR, "fake_profiles.csv")

# ---------------------------------------------------------------
# Limits (Design section 4). TO CONFIRM = still TBD in the Design.
# ---------------------------------------------------------------
OXYGEN_RED = 92            # 92% or lower = Red (NHS England)
OXYGEN_YELLOW = 94         # 93-94% = Yellow (NHS England)
OXYGEN_MINUTES = 5         # TO CONFIRM
HEART_MINUTES = 10

# Heart rate limits per age group: (from age, to age, name, Red below, Red above).
# Children have a much higher normal heart rate than adults.
# Weight and sex are read but not used: medical limits are set by age, and a
# 20 kg wearer is a child, which the age already covers.
AGE_GROUPS = [
    (0, 11, "child", 60, 180),     # TO CONFIRM with a paediatric source (e.g. PALS)
    (12, 64, "adult", 40, 100),    # Design 4.2. Above 100: TO CONFIRM ("at rest" not checked)
    (65, 200, "older adult", 40, 100),  # TO CONFIRM: same as adult for now
]
DEFAULT_GROUP = "adult"  # used when a wearer has no profile

# Values outside these ranges cannot be right. TO CONFIRM: my own placeholders.
VALID = {"heart_rate": (20, 250), "blood_oxygen": (50, 100)}

# Each rule: name, column, check(value, limits), minutes in a row, status, reason
RULES = [
    ("oxygen_red", "blood_oxygen", lambda v, lim: v <= OXYGEN_RED, OXYGEN_MINUTES, "Red",
     "Blood oxygen {value}% for {minutes} minutes. Please check with a finger oximeter."),
    ("heart_low", "heart_rate", lambda v, lim: v < lim["low"], HEART_MINUTES, "Red",
     "Heart rate critically low ({value} bpm) for {minutes} minutes (limit for {group}: {low} bpm)."),
    ("heart_high", "heart_rate", lambda v, lim: v > lim["high"], HEART_MINUTES, "Red",
     "Heart rate critically high ({value} bpm) for {minutes} minutes (limit for {group}: {high} bpm)."),
    ("oxygen_yellow", "blood_oxygen", lambda v, lim: OXYGEN_RED < v <= OXYGEN_YELLOW, OXYGEN_MINUTES, "Yellow",
     "Potentially low blood oxygen ({value}%) for {minutes} minutes. Please check with a finger oximeter."),
]

RANK = {"Green": 0, "Yellow": 1, "Red": 2}


# 1. Loader + quality check --------------------------------------
def load_readings(path, quiet=False):
    """Reads the CSV. Impossible values become None so they are not used."""
    readings = []
    with open(path) as file:
        for row in csv.DictReader(file):
            row["time"] = datetime.strptime(row["time"], "%Y-%m-%d %H:%M")
            for column, (low, high) in VALID.items():
                value = float(row[column])
                if low <= value <= high:
                    row[column] = value
                else:
                    if not quiet:
                        print(f"  Skipped: {row['bracelet_id']} {row['time']} {column} = {value:g}")
                    row[column] = None
            readings.append(row)
    return readings


# Profiles (the User table) -------------------------------------
def load_profiles(path):
    """Reads age, sex, weight and height per bracelet."""
    profiles = {}
    if os.path.exists(path):
        with open(path) as file:
            for row in csv.DictReader(file):
                row["age"] = int(row["age"])
                profiles[row["bracelet_id"]] = row
    return profiles


def limits_for(profile):
    """The heart rate limits for this wearer's age group."""
    for start, end, group, low, high in AGE_GROUPS:
        if profile and start <= profile["age"] <= end:
            return {"group": group, "low": low, "high": high}
        if not profile and group == DEFAULT_GROUP:
            return {"group": group, "low": low, "high": high}


# 2. Safety rules + reason ---------------------------------------
def personal_reason(personal, bracelet, time):
    """The personal check result that counts at this time: the last checked
    hour that has already ended. It stays until the next checked hour ends."""
    hours = personal.get(bracelet, [])
    ends = [hour + timedelta(hours=1) for hour, _ in hours]
    index = bisect.bisect_right(ends, time) - 1
    return hours[index][1] if index >= 0 else None


def run_rules(readings, personal=None, profiles=None):
    """Goes through the readings minute by minute. Counts how many minutes
    in a row each rule is broken. Writes a status change when the status changes.
    personal = {bracelet: [(hour, reason or None), ...]} from the personal check."""
    personal = personal or {}
    profiles = profiles or {}
    changes = []
    status = {}      # bracelet -> current status
    counts = {}      # (bracelet, rule) -> minutes in a row
    last_time = {}   # bracelet -> time of the last reading

    for row in readings:
        bracelet, time = row["bracelet_id"], row["time"]

        # A gap (more than 1 minute since the last reading) resets all counts
        if bracelet in last_time and (time - last_time[bracelet]).total_seconds() > 60:
            print(f"  Gap: {bracelet} no readings between {last_time[bracelet]} and {time}")
            for rule in RULES:
                counts[(bracelet, rule[0])] = 0
        last_time[bracelet] = time
        limits = limits_for(profiles.get(bracelet))

        new_status, reasons = "Green", []
        for name, column, check, minutes, rule_status, reason in RULES:
            value = row[column]
            key = (bracelet, name)
            if value is not None and check(value, limits):
                counts[key] = counts.get(key, 0) + 1
            else:
                counts[key] = 0
            if counts[key] >= minutes and RANK[rule_status] >= RANK[new_status]:
                if RANK[rule_status] > RANK[new_status]:
                    reasons = []
                new_status = rule_status
                reasons.append(reason.format(value=round(value), minutes=counts[key], **limits))

        # Personal check: Yellow, but never above Red
        reason = personal_reason(personal, bracelet, time)
        if reason and new_status != "Red":
            new_status = "Yellow"
            reasons.append(reason)

        # 3. Status writer: only when the status changes
        if status.get(bracelet) != new_status:
            changes.append([bracelet, time, status.get(bracelet, ""), new_status, " ".join(reasons)])
            status[bracelet] = new_status

    return changes


def save(changes, path):
    with open(path, "w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["bracelet_id", "time", "previous_status", "new_status", "reason"])
        writer.writerows(changes)


def main():
    if not os.path.exists(READINGS_FILE):
        fake_data.make_file(READINGS_FILE)
    if not os.path.exists(PROFILES_FILE):
        fake_data.make_profiles_file(PROFILES_FILE)

    print("Profiles:")
    profiles = load_profiles(PROFILES_FILE)
    for bracelet in sorted({row["bracelet_id"] for row in load_readings(READINGS_FILE, quiet=True)}):
        if bracelet not in profiles:
            print(f"  {bracelet}: no profile, using {DEFAULT_GROUP} limits")
    for bracelet, profile in sorted(profiles.items()):
        limits = limits_for(profile)
        if limits["group"] != "adult":
            print(f"  {bracelet}: age {profile['age']} -> {limits['group']} limits "
                  f"({limits['low']}-{limits['high']} bpm)")
    print()

    print("Quality check:")
    readings = load_readings(READINGS_FILE)
    readings.sort(key=lambda row: (row["bracelet_id"], row["time"]))

    print("\nPersonal check:")
    results = simple_check.check_all(readings)
    personal = {}
    for (bracelet, hour), reason in sorted(results.items()):
        personal.setdefault(bracelet, []).append((hour, reason))
    unusual = sum(1 for reason in results.values() if reason)
    print(f"  {len(results)} night hours checked, {unusual} unusual")

    print("\nStatus changes:")
    changes = run_rules(readings, personal, profiles)
    for bracelet, time, before, after, reason in changes:
        if before:  # skip the first Green of every bracelet
            print(f"  {bracelet}  {time:%d %b %H:%M}  {before} -> {after}  {reason}")
    save(changes, STATUS_FILE)
    print(f"\nSaved to {STATUS_FILE}")


if __name__ == "__main__":
    main()
