"""Run the published example data through the same SDK as room imports."""
import json
from pathlib import Path
import unittest

from server.extensions import builder, logic


def launch(name):
    path = Path(__file__).parents[1] / "examples" / (name + ".sdk.json")
    plan, _ = builder.validate(json.loads(path.read_text(encoding="utf-8")))
    state = logic.State()
    logic.dispatch(plan, state, [("room.start", None, None, None, None)], 0)
    return plan, state


class ExampleTests(unittest.TestCase):
    def test_lanes_timer_and_outcomes(self):
        for base, winner in (("东水晶", "西队"), ("西水晶", "东队")):
            with self.subTest(base=base):
                plan, state = launch("lanes")
                scene = state.scene
                self.assertEqual(len(scene.defs.routes), 3)
                self.assertEqual(len(scene.units), 14)
                logic.dispatch(plan, state, [], 29.9)
                self.assertEqual(state.vars["波次"], 1)
                logic.dispatch(plan, state, [], 30)
                self.assertEqual(state.vars["波次"], 2)
                self.assertEqual(len(scene.units), 26)
                scene.apply(dict(type="entity.damage", id=base, amount=735), 31)
                logic.dispatch(plan, state, [], 31)
                self.assertTrue(state.finished)
                self.assertIn(winner, logic.snapshot(plan, state, 31)["objective"])
                self.assertNotIn("出兵", state.timers)

    def test_shared_animation_clock(self):
        plan, state = launch("ensemble")
        props = logic.snapshot(plan, state, 1.5)["props"]
        self.assertEqual([p["elapsedMs"] for p in props], [1500]*3)
        clips = [p["animation"] for p in props]
        self.assertEqual([c.get("delay", 0) for c in clips], [0, .5, 1])
        for clip in clips:
            self.assertEqual(clip["tracks"], clips[0]["tracks"])
            self.assertEqual(clip["beats"] * 60 / clip["bpm"], 4)
