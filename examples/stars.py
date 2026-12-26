"""Run a complete room without a game client, credentials or a network."""
from pathlib import Path

from server.extensions import builder, runtime, world, worldspec


def main():
    source = Path(__file__).with_name("stars.sdk.json").read_text(encoding="utf-8")
    plan, _ = builder.validate(worldspec.loads(source))
    room = runtime.RoomRuntime()
    room.activate(plan, [])
    room.tick()
    spaces = world.get_spaces("27", 1)
    print(plan.script["title"])
    for number, expected in [(1, 1), (2, 2), (1, 2), (3, 3)]:
        room.enqueue("player.move", 1, spaces[number - 1]["center"])
        notices = room.tick()
        snapshot = room.snapshot()
        count = len(snapshot["visited"])
        actors = len(room.entities())
        print(f"办公室 {number} · 向导 {actors} 人 · 探索 {count}/3 · {snapshot['weather']}")
        assert count == expected and actors == 5
        assert (snapshot["weather"] == "stars") == (count == 3)
        for message in notices or ():
            print(message)
    assert snapshot["questStatus"] == "complete"
    room.disable()
    assert not room.entities()
    room.rollback([])
    room.tick()
    assert room.snapshot()["questStatus"] == "complete"
    print("停用并回滚成功，保留完成进度。")


if __name__ == "__main__":
    main()
