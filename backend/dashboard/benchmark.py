"""Read-only, versioned benchmark snapshot assembled from recorded artifacts."""

import json
from pathlib import Path


SNAPSHOT_PATH = Path(__file__).with_name("benchmark_snapshot.json")


def load_benchmark_snapshot():
    """Load the checked-in snapshot; this function performs no model or DB work."""
    with SNAPSHOT_PATH.open(encoding="utf-8") as snapshot_file:
        return json.load(snapshot_file)
