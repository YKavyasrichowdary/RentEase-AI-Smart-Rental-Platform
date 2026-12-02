
import pandas as pd
from pathlib import Path
from sklearn.model_selection import train_test_split

ROOT = Path(__file__).resolve().parents[2]

FILE = ROOT / "ml-service/data/processed/hyderabad_training_data.csv"

df = pd.read_csv(FILE)

X = df.drop(columns=["Rent"])
y = df["Rent"].astype(float)

X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.20, random_state=42
)

train = X_train.copy()
train["Rent"] = y_train

test = X_test.copy()
test["Rent"] = y_test

print("\n========== RENT DISTRIBUTION BY BHK ==========")

for bhk in [1, 2, 3]:

    train_bhk = train[train["BHK"] == bhk]["Rent"]
    test_bhk = test[test["BHK"] == bhk]["Rent"]

    print(f"\n{bhk} BHK")

    print("Training records:", len(train_bhk))
    print("Training mean: ₹", round(train_bhk.mean(), 2))
    print("Training median: ₹", round(train_bhk.median(), 2))
    print("Training maximum: ₹", round(train_bhk.max(), 2))

    print("Test records:", len(test_bhk))
    print("Test mean: ₹", round(test_bhk.mean(), 2))
    print("Test median: ₹", round(test_bhk.median(), 2))
    print("Test maximum: ₹", round(test_bhk.max(), 2))


print("\n========== HIGH-RENT 3 BHK TRAINING RECORDS ==========")

high_rent = train[
    (train["BHK"] == 3) &
    (train["Rent"] >= 60000)
].sort_values("Rent", ascending=False)

columns = [
    "BHK",
    "Size",
    "Bathroom",
    "Furnishing Status",
    "Area Locality",
    "Rent"
]

print("Records with rent >= ₹60,000:", len(high_rent))

if len(high_rent) > 0:
    print(high_rent[columns].to_string(index=False))
else:
    print("No records found.")


print("\n========== 3 BHK RENT BAND COUNTS ==========")

bins = [0, 10000, 20000, 35000, 60000, float("inf")]

labels = [
    "Below 10K",
    "10K-20K",
    "20K-35K",
    "35K-60K",
    "Above 60K"
]

for name, data in [("Training", train), ("Test", test)]:

    subset = data[data["BHK"] == 3].copy()

    subset["Rent_Range"] = pd.cut(
        subset["Rent"],
        bins=bins,
        labels=labels
    )

    print(f"\n{name}:")
    print(subset["Rent_Range"].value_counts().sort_index().to_string())


print("\nDistribution analysis completed.")
