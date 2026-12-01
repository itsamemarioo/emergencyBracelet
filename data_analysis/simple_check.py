
import os
import statistics
import fake_data

LEARNING_NIGHTS = 5        # Design 5.3: my own choice, to test
MIN_READINGS_PER_HOUR = 50 # an hour with fewer readings is not used
MIN_HOURS_PER_NIGHT = 6    # a night with fewer clean hours does not count
SIMPLE_LIMIT = 3           # simple check: more than 3 x the usual spread = unusual

FEATURES = ["hr_mean", "hr_min", "oxygen_mean", "temp_mean"]

# The smallest change that matters for a nurse. Smaller changes never set
# Yellow, even if they are unusual for this person. TO CONFIRM: my own choice.
# Blood oxygen only counts when it goes DOWN.
MIN_CHANGE = {"hr_mean": 5, "hr_min": 5, "oxygen_mean": 2, "temp_mean": 0.5}


# 1. Summariser --------------------------------------------------
def summarise(readings):
    """Groups the readings per bracelet per night hour."""
    groups = {}
    for row in readings:
        if not fake_data.is_night(row["time"]):
            continue  # no movement data, so only nights count as resting
        key = (row["bracelet_id"], row["time"].replace(minute=0))
        groups.setdefault(key, []).append(row)

    hours = []
    for (bracelet, hour), rows in sorted(groups.items()):
        heart = [r["heart_rate"] for r in rows if r["heart_rate"] is not None]
        oxygen = [r["blood_oxygen"] for r in rows if r["blood_oxygen"] is not None]
        temp = [float(r["temperature"]) for r in rows]
        if len(heart) < MIN_READINGS_PER_HOUR or len(oxygen) < MIN_READINGS_PER_HOUR:
            continue
        hours.append({
            "bracelet_id": bracelet,
            "hour": hour,
            "night": fake_data.night_of(hour),
            "hr_mean": statistics.mean(heart),
            "hr_min": min(heart),
            "oxygen_mean": statistics.mean(oxygen),
            "oxygen_min": min(oxygen),
            "temp_mean": statistics.mean(temp),
        })
    return hours


def is_clean(hour):
    """Hours where a safety rule could fire are not used to learn 'normal'."""
    return hour["hr_min"] >= 40 and hour["oxygen_min"] > 94


# 2. Learning period ---------------------------------------------
def split_learning(hours):
    """Returns (learning hours, hours to check) for one bracelet."""
    nights = {}
    for hour in hours:
        if is_clean(hour):
            nights[hour["night"]] = nights.get(hour["night"], 0) + 1
    good_nights = sorted(n for n, count in nights.items() if count >= MIN_HOURS_PER_NIGHT)
    if len(good_nights) < LEARNING_NIGHTS:
        return [], []  # still learning: only the rules decide
    last_learning = good_nights[LEARNING_NIGHTS - 1]
    learning = [h for h in hours if h["night"] <= last_learning and is_clean(h)]
    to_check = [h for h in hours if h["night"] > last_learning]
    return learning, to_check


def usual_values(learning):
    """The person's usual value and spread for every feature."""
    usual = {}
    for feature in FEATURES:
        values = [h[feature] for h in learning]
        usual[feature] = (statistics.mean(values), statistics.stdev(values))
    return usual


# 3. Simple check ---------------------------------
def simple_says_unusual(usual, hour):
    for feature in FEATURES:
        mean, spread = usual[feature]
        if spread > 0 and abs(hour[feature] - mean) > SIMPLE_LIMIT * spread:
            return True
    return False


# Minimum real change -------------------------------------------
def big_enough(usual, hour, feature):
    """True if the change from usual is at least MIN_CHANGE."""
    change = hour[feature] - usual[feature][0]
    if feature == "oxygen_mean":
        return -change >= MIN_CHANGE[feature]  # only a drop counts
    return abs(change) >= MIN_CHANGE[feature]


def has_real_change(usual, hour):
    return any(big_enough(usual, hour, feature) for feature in FEATURES)


# 4. Reason builder ----------------------------------------------
def build_reason(usual, hour):
    """Explains the big-enough feature that is furthest from the person's usual value."""
    def distance(feature):
        mean, spread = usual[feature]
        return abs(hour[feature] - mean) / spread if spread > 0 else 0

    candidates = [f for f in FEATURES if big_enough(usual, hour, f)] or FEATURES
    feature = max(candidates, key=distance)
    end = " This is not a diagnosis."

    if feature in ("hr_mean", "hr_min"):
        usual_min = round(usual["hr_min"][0])
        diff = round(hour["hr_min"] - usual["hr_min"][0])
        word = "higher" if diff >= 0 else "lower"
        return (f"Night-time heart rate was at least {round(hour['hr_min'])} bpm, about "
                f"{abs(diff)} bpm {word} than usual for this person (usual: {usual_min} bpm).{end}")
    if feature == "temp_mean":
        diff = hour["temp_mean"] - usual["temp_mean"][0]
        word = "higher" if diff >= 0 else "lower"
        return f"Skin temperature was {abs(diff):.1f} °C {word} than usual for this person.{end}"
    usual_oxygen = usual["oxygen_mean"][0]
    word = "higher" if hour["oxygen_mean"] >= usual_oxygen else "lower"
    return (f"Night-time blood oxygen was {hour['oxygen_mean']:.1f}% on average, "
            f"{word} than usual for this person (usual: {usual_oxygen:.1f}%).{end}")


# Putting it together --------------------------------------------
def check_all(readings):
    """Returns {(bracelet, hour): reason or None} for every checked hour.
    A reason means the hour was unusual."""
    hours = summarise(readings)
    results = {}
    for bracelet in sorted({h["bracelet_id"] for h in hours}):
        mine = [h for h in hours if h["bracelet_id"] == bracelet]
        learning, to_check = split_learning(mine)
        if not learning:
            continue
        usual = usual_values(learning)
        for hour in to_check:
            unusual = simple_says_unusual(usual, hour) and has_real_change(usual, hour)
            results[(bracelet, hour["hour"])] = build_reason(usual, hour) if unusual else None
    return results


# Test T7 -----------------------------------------------
def score(results):
    """Counts catches and false alarms against the known abnormal hours."""
    caught = missed = false_alarms = 0
    for (bracelet, hour), reason in results.items():
        abnormal = fake_data.is_known_abnormal(bracelet, hour)
        if abnormal and reason:
            caught += 1
        elif abnormal:
            missed += 1
        elif reason:
            false_alarms += 1
    return caught, missed, false_alarms, len(results)


def compare(readings):
    print("T7: who finds the known abnormal night hours?\n")
    print(f"  {'Version':<22}{'Caught':>8}{'Missed':>8}{'False alarms':>14}{'Hours checked':>15}")
    simple = check_all(readings)
    known = sum(1 for key in simple if fake_data.is_known_abnormal(*key))
    rows = [
        ("Rules only", (0, known, 0, len(simple))),
        ("Simple check", score(simple)),
    ]
    for name, (caught, missed, false_alarms, total) in rows:
        print(f"  {name:<22}{caught:>8}{missed:>8}{false_alarms:>14}{total:>15}")
    print("\n  Rules only catches nothing here on purpose: these test cases")
    print("  break no safety rule. Only a personal check can find them.")

    print("\nUnusual hours found by the simple check:")
    for (bracelet, hour), reason in sorted(simple.items()):
        if reason:
            mark = "known" if fake_data.is_known_abnormal(bracelet, hour) else "FALSE ALARM"
            print(f"  {bracelet}  {hour:%d %b %H:00}  [{mark}]  {reason}")
    return simple


if __name__ == "__main__":
    import pipeline
    if not os.path.exists(pipeline.READINGS_FILE):
        fake_data.make_file(pipeline.READINGS_FILE)
    compare(pipeline.load_readings(pipeline.READINGS_FILE, quiet=True))
