"""Rebuild all six game models in Blender."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from predators import build_enemies
from marrow import build_marrow
from ossuary import build_ossuary
from pickups import build_pickups

build_enemies()
build_marrow()
build_ossuary()
build_pickups()
