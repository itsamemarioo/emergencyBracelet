
import csv
import random
import os
from datetime import datetime, timedelta

random.seed(42)  # the same fake data every time

START = datetime(2026, 11, 16, 0, 0)
DAYS = 8
DAY_3 = START + timedelta(days=2)  # all safety rule tests happen on day 3

BRACELETS = ["B01", "B02", "B03", "B04", "B05", "B06", "B07", "B08", "B09", "B10", "B11"]

# Each person's own normal: (night heart rate, day heart rate, skin temperature)
BASE = {
    "B01": (55, 75, 33.2), "B02": (52, 72, 33.0), "B03": (58, 78, 33.4),
    "B04": (50, 70, 32.9), "B05": (56, 76, 33.3), "B06": (54, 74, 33.1),
    "B07": (52, 70, 33.0), "B08": (57, 77, 33.5), "B09": (53, 73, 33.2),
    "B10": (85, 105, 33.6), "B11": (58, 72, 32.8),
}

# Fake User table: age, sex, weight (kg), height (cm)
PROFILES = {
    "B01": (34, "F", 62, 168), "B02": (45, "M", 80, 178), "B03": (27, "F", 55, 160),
    "B04": (52, "M", 95, 182), "B05": (61, "F", 70, 165), "B06": (19, "M", 68, 175),
    "B07": (38, "F", 58, 163), "B08": (29, "M", 74, 180), "B09": (41, "F", 66, 170),
    "B10": (6, "M", 20, 116), "B11": (80, "F", 54, 158),
}

# Every night is a little different (-2 to +2 bpm)
NIGHT_SHIFT = {(b, d): random.randint(-2, 2) for b in BRACELETS for d in range(-1, DAYS)}

# The known abnormal hours, so the test can count what was caught (T7).
# (bracelet, first hour, number of hours)
KNOWN_ABNORMAL = [
    ("B07", datetime(2026, 11, 22, 22), 8),
    ("B08", datetime(2026, 11, 22, 1), 3),
    ("B09", datetime(2026, 11, 23, 2), 3),
]


def between(time, start, minutes):
    return start <= time < start + timedelta(minutes=minutes)


def is_night(time):
    return time.hour >= 22 or time.hour < 6


def night_of(time):
    """The night starts at 22:00. 03:00 on the 19th belongs to the night of the 18th."""
    if time.hour < 6:
        return (time - timedelta(days=1)).date()
    return time.date()


def is_known_abnormal(bracelet, hour):
    for b, first, hours in KNOWN_ABNORMAL:
        if b == bracelet and first <= hour < first + timedelta(hours=hours):
            return True
    return False


def make_reading(bracelet, time):
    night_hr, day_hr, temp = BASE[bracelet]

    # Normal values (lower heart rate at night)
    if is_night(time):
        day_number = (night_of(time) - START.date()).days
        heart_rate = night_hr + NIGHT_SHIFT[(bracelet, day_number)] + random.randint(-4, 4)
    else:
        heart_rate = day_hr + random.randint(-8, 8)
    oxygen = random.randint(95, 99)
    temperature = round(temp + random.uniform(-0.5, 0.5), 1)

    # Safety rule tests
    if bracelet == "B02" and between(time, DAY_3.replace(hour=14), 12):
        heart_rate = 38
    if bracelet == "B03" and between(time, DAY_3.replace(hour=14), 3):
        heart_rate = 38
    if bracelet == "B04" and between(time, DAY_3.replace(hour=3), 15):
        oxygen = 91
    if bracelet == "B05" and between(time, DAY_3.replace(hour=3), 15):
        oxygen = 94
    if bracelet == "B06":
        if time == DAY_3.replace(hour=10, minute=0):
            heart_rate = 0
        if time == DAY_3.replace(hour=10, minute=1):
            oxygen = 120
        if between(time, DAY_3.replace(hour=12), 10):
            return None  # 10 minutes with no readings

    # Personal check tests
    hour = time.replace(minute=0)
    if is_known_abnormal(bracelet, hour):
        if bracelet == "B07":
            heart_rate += 12
        if bracelet == "B08":
            temperature = round(temperature + 1.2, 1)
        if bracelet == "B09":
            heart_rate += 6

    return [bracelet, time.strftime("%Y-%m-%d %H:%M"), heart_rate, oxygen, temperature]


def make_profiles_file(path):
    with open(path, "w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["user_id", "bracelet_id", "age", "sex", "weight_kg", "height_cm"])
        for number, bracelet in enumerate(BRACELETS, start=1):
            writer.writerow([f"U{number:02d}", bracelet, *PROFILES[bracelet]])
    print(f"Made fake profiles: {path}")


def make_file(path):
    with open(path, "w", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(["bracelet_id", "time", "heart_rate", "blood_oxygen", "temperature"])
        for bracelet in BRACELETS:
            for minute in range(DAYS * 24 * 60):
                row = make_reading(bracelet, START + timedelta(minutes=minute))
                if row:
                    writer.writerow(row)
    print(f"Made fake data: {path}")


if __name__ == "__main__":
    base_dir = os.path.dirname(os.path.abspath(__file__))
    make_file(os.path.join(base_dir, "fake_readings.csv"))
    make_profiles_file(os.path.join(base_dir, "fake_profiles.csv"))
