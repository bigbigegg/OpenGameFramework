"""Check the packaged reference map using the same readers as the game."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from server import defense_geometry
from server.extensions import flight, navigation, walking, world, worldspec


def check():
    grid = walking._grid()
    if min(grid["cols"], grid["rows"], grid["cell"]) <= 0 or (
            len(grid["bits"]) != (grid["cols"] * grid["rows"] + 7) // 8):
        raise ValueError("Unexpected navigation grid dimensions")
    if not navigation.LANDMARKS:
        raise ValueError("Empty landmark catalog")
    for name in navigation.LANDMARKS:
        sites = navigation.spawns(name, 10)
        if len(set(sites)) != 10 or not all(walking._outdoor(*p) for p in sites):
            raise ValueError(f"Invalid outdoor spawns near {name}")
    roots = set()
    for key, block in flight.BLOCKS.items():
        if not block["roots"] or not all(math.isfinite(v) and v > 0 for v in block["size"]):
            raise ValueError(f"Missing mesh or invalid dimensions for building {key}")
        for root in block["roots"]:
            if root in roots:
                raise ValueError(f"Multiple owners for mesh {root}")
            roots.add(root)
    rooms = spawns = 0
    for key, building in world.BUILDINGS.items():
        if key in flight.BLOCKS and building["name"] != flight.name(key):
            raise ValueError(f"Conflicting names for building {key}")
        for floor, spaces in building["floors"].items():
            for zone, space in enumerate(spaces, 1):
                rooms += 1
                location = f"{key}/{floor}/{zone}"
                if world.locate(spaces, space["center"]) != zone:
                    raise ValueError(f"Unexpected room center at {location}")
                for point in space["points"]:
                    if world.locate(spaces, point) != zone or not defense_geometry.supports(point, 1.8):
                        raise ValueError(f"Invalid spawn at {location}: {point}")
                    spawns += 1
    if not (rooms and spawns and roots):
        raise ValueError("Empty map catalog")
    print(f"{len(world.BUILDINGS)} indoor buildings, {rooms} spaces, {spawns} spawn points")
    print(f"{len(flight.BLOCKS)} flight buildings, {len(roots)} mesh roots")
    print(f"{len(navigation.LANDMARKS)} outdoor landmarks")
    print(f"mapRevision {worldspec.MAP_REVISION}")


if __name__ == "__main__":
    check()
