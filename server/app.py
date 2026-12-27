"""OpenGameFramework local reference host. Start with python -m server.app.

Only the dream room protocol is served here. Authentication is in memory and
requires an explicit administrator password, even on the loopback interface.
"""
from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import math
import os
from pathlib import Path
import re
import secrets
import struct
import time
from dataclasses import dataclass, field
from typing import Any

from aiohttp import WSMsgType, web

from .extensions import bridge, captures, combat, diagnostics, runtime, voice

ROOT = Path(__file__).resolve().parents[1]
NPC_ID_BASE = 60000
ROOM_IDLE_DESTROY_S = 600
OWNER_GRACE_S = 30
SEAT_S = 180
DREAM_MAX_ROOMS = 10
DREAM_CAPACITY = 10
SESSION_SECONDS = 8 * 3600
NAME_PATTERN = re.compile(r"^[A-Za-z0-9_\u4e00-\u9fff]{1,14}$")
# Keep the legacy 11-byte record for small positions. Reserve 0xffff as a
# per-record extension tag only when X/Z exceed int16 at 2 cm precision.
WIDE_MOVE = struct.Struct("<HHihihB")
MOVE_STRUCT = struct.Struct("<HhhhhB")  # id, x*50, y*50, z*50, yaw*1000, air
LOG = logging.getLogger("campus")


def _server_env():
    return os.getenv("OGF_ENV", "prod")


def compact_json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def _defense_guest(request: web.Request, response: web.StreamResponse | None = None) -> str:
    # A player id only lasts for a socket. The browser keeps the guest identity
    # across reloads, without publishing it in player lists or invitation URLs.
    cookie = "campus_guest_test" if _server_env() == "test" else "campus_guest"
    value = request.cookies.get(cookie, "")
    if re.fullmatch(r"[a-f0-9]{48}", value):
        return value
    if response is None:
        return ""
    value = secrets.token_hex(24)
    response.set_cookie(cookie, value, path="/", httponly=True, samesite="Lax", secure=request.secure)
    return value


@dataclass
class Player:
    ws: web.WebSocketResponse
    id: int
    name: str = ""
    color: int = 0
    joined: bool = False
    x: int | None = None
    y: int | None = None
    z: int | None = None
    yaw: int = 0
    air: int = 0
    dream_frame: tuple | None = None
    sending_dream_frame: bool = False
    room_id: int = 0
    hp: int = 100
    mode_stats: dict = field(default_factory=dict)
    last_room_create: float = -5.0
    guest: str = field(default_factory=lambda: secrets.token_hex(24), repr=False)
    local_client: bool = False
    admin_session_key: str = field(default="", repr=False)

    def position(self) -> list[float] | None:
        if self.x is None or self.y is None or self.z is None:
            return None
        return [round(self.x / 50.0, 2), round(self.y / 50.0, 2), round(self.z / 50.0, 2)]

    def movement_bytes(self) -> bytes:
        if not (-32768 <= (self.x or 0) <= 32767 and -32768 <= (self.z or 0) <= 32767):
            return WIDE_MOVE.pack(65535, self.id, self.x or 0, self.y or 0, self.z or 0, self.yaw, self.air)
        return MOVE_STRUCT.pack(
            self.id,
            self.x or 0,
            self.y or 0,
            self.z or 0,
            self.yaw,
            self.air,
        )


@dataclass
class Room:
    id: int
    name: str
    mode_id: str
    owner_id: int | None = None
    owner_name: str = ""
    owner_guest: str = field(default="", repr=False)
    owner_deadline: float | None = None
    visibility: str = "public"
    max_players: int = DREAM_CAPACITY
    reservations: dict = field(default_factory=dict)
    kicked_until: dict = field(default_factory=dict)
    last_members: tuple | None = None
    empty_since: float | None = None
    mode_state: dict = field(default_factory=dict)
    zombies: list = field(default_factory=list)
    extension_npcs: list = field(default_factory=list)
    runtime: runtime.RoomRuntime | None = None


class DreamMode:
    id = "dream"
    name = "造梦师"

    @staticmethod
    def info(room):
        active = room.runtime.active
        return {"title": active.plan.title if active else "", "revision": room.runtime.revision}


class CampusHub:
    _defense_guest = staticmethod(_defense_guest)

    def __init__(self, username, password):
        if not isinstance(password, str) or not password.strip():
            raise ValueError("Set OGF_ADMIN_PASSWORD before starting the host")
        self._password = password.encode()
        self.admin_cookie = "ogf_admin"
        self.admin_config = dict(username=username, sessions={})
        self.failures = {}
        self.clients = {}
        self.rooms = {}
        self.next_id = 1
        self.lock = asyncio.Lock()
        self.extension_tasks = set()
        self.dream_diagnostics = diagnostics.enabled(_server_env())

    def _room_of(self, player):
        return self.rooms[player.room_id]

    def _room_players(self, room_id):
        return [p for p in self.clients.values() if p.joined and p.room_id == room_id]

    def _new_id(self) -> int:
        used = {player.id for player in self.clients.values()}
        # Leave the high part of the 16-bit movement ID space for NPCs and mobs.
        for _ in range(NPC_ID_BASE-1):
            candidate = self.next_id
            self.next_id = 1 if candidate >= NPC_ID_BASE-1 else candidate + 1
            if candidate not in used:
                return candidate
        raise RuntimeError("No player ids available")

    @staticmethod
    def _valid_name(value: Any) -> bool:
        return isinstance(value, str) and bool(NAME_PATTERN.fullmatch(value))

    async def _send_text(self, ws: web.WebSocketResponse, payload: str) -> bool:
        if ws.closed:
            return False
        try:
            await ws.send_str(payload)
            return True
        except (ConnectionError, RuntimeError, UnicodeError):
            return False

    async def _send_bytes(self, ws: web.WebSocketResponse, payload: bytes) -> bool:
        if ws.closed:
            return False
        try:
            await ws.send_bytes(payload)
            return True
        except (ConnectionError, RuntimeError, UnicodeError):
            return False

    def _admin_session_key(self, request: web.Request) -> str:
        tok = request.cookies.get(self.admin_cookie) or ""
        return hashlib.sha256(tok.encode()).hexdigest() if tok else ""

    def _admin_session(self, request: web.Request) -> dict[str, Any] | None:
        key = self._admin_session_key(request)
        expiry = self.admin_config["sessions"].get(key, 0)
        if expiry <= time.time():
            return None
        return {"expires": expiry, "username": self.admin_config["username"]}

    def _ai_access(self, key: str) -> bool:
        return bool(key and not self.admin_config.get("mustChangePassword")
                    and self.admin_config.get("sessions", {}).get(key, 0) > time.time())

    async def _check_ai_member_locked(self, player: Player) -> bool:
        if not player.joined or not self._room_of(player).runtime or self._ai_access(player.admin_session_key):
            return True
        rid = player.room_id
        await self._leave_live_locked(player)
        await self._send_text(player.ws, compact_json(["room_kicked", rid, "admin_required"]))
        return False

    def _admin_guard(self, request: web.Request, allow_must_change: bool = False):
        sess = self._admin_session(request)
        if not sess:
            return None, web.json_response({"ok": False, "error": "unauthorized"}, status=401)
        if not allow_must_change and self.admin_config.get("mustChangePassword"):
            return None, web.json_response({"ok": False, "error": "must_change_password"}, status=403)
        return sess, None

    async def api_admin_status(self, request):
        return web.json_response({"loggedIn": self._ai_access(self._admin_session_key(request))},
                                 headers={"Cache-Control": "no-store"})

    async def api_admin_login(self, request):
        if request.content_type != "application/json" or (request.content_length or 0) > 4096:
            raise web.HTTPBadRequest()
        try:
            data = await request.json()
        except (ValueError, RecursionError):
            raise web.HTTPBadRequest()
        now = time.time()
        failed = [t for t in self.failures.get(request.remote, ()) if now - t < 60]
        if len(failed) >= 10:
            return web.json_response({"ok": False}, status=429)
        if (not isinstance(data, dict) or data.get("username") != self.admin_config["username"]
                or not isinstance(data.get("password"), str)
                or not secrets.compare_digest(data["password"].encode("utf8", "replace"), self._password)):
            self.failures[request.remote] = failed + [now]
            return web.json_response({"ok": False}, status=401)
        self.failures.pop(request.remote, None)
        sessions = self.admin_config["sessions"]
        for key in list(sessions):
            if sessions[key] <= now:
                del sessions[key]
        token = secrets.token_hex(32)
        sessions[hashlib.sha256(token.encode()).hexdigest()] = now + SESSION_SECONDS
        response = web.json_response({"ok": True}, headers={"Cache-Control": "no-store"})
        response.set_cookie(self.admin_cookie, token, max_age=SESSION_SECONDS, httponly=True,
                            secure=request.secure, samesite="Strict")
        _defense_guest(request, response)
        return response

    async def api_admin_logout(self, request):
        key = self._admin_session_key(request)
        async with self.lock:
            self.admin_config["sessions"].pop(key, None)
            for player in list(self.clients.values()):
                if player.admin_session_key == key:
                    await self._check_ai_member_locked(player)
        response = web.json_response({"ok": True})
        response.del_cookie(self.admin_cookie)
        return response

    def _npc_move_packet_locked(self, entities: list[dict[str, Any]]) -> bytes:
        if not entities:
            return b""
        now = time.monotonic()
        parts: list[bytes] = []
        for n in entities:
            y = n["y"]
            air = 0
            if n["jump_start"]:
                u = (now - n["jump_start"]) / n["jump_dur"]
                if u >= 1.0:
                    n["jump_start"] = 0.0
                    u = 1.0
                else:
                    air = 1
                y = n["y"] + 4.0 * n["jump_h"] * u * (1.0 - u)
            wrapped = ((n["yaw"] + math.pi) % (2 * math.pi)) - math.pi
            x50, z50 = round(n["x"] * 50), round(n["z"] * 50)
            y50 = max(-32768, min(32767, round(y * 50)))
            pose = (n["id"], x50, y50, z50, round(wrapped * 1000), air)
            if -32768 <= x50 <= 32767 and -32768 <= z50 <= 32767:
                parts.append(MOVE_STRUCT.pack(*pose))
            else:
                parts.append(WIDE_MOVE.pack(65535, *pose))
        return b"".join(parts)

    async def broadcast_roster(self, room_id):
        room = self.rooms[room_id]
        players = self._room_players(room_id)
        if not players:
            return
        entries = [[p.id, p.name, p.color, 0, "", "player", "empty", ""] for p in players]
        entries.extend([n["id"], n["name"], n["color"], 0, "", "extension"] for n in room.extension_npcs)
        entries.extend([z["id"], z["name"], z.get("color", 0), 0, "", "zombie", z.get("type", "normal"),
                        z["hp"], z["max_hp"]] for z in room.zombies if not z.get("dead") and not z.get("hidden"))
        payload = compact_json(["list", entries, room.max_players])
        for player in players:
            await self._send_text(player.ws, payload)
        await self._defense_members_locked(room, players)

    async def send_snapshots(self, target: Player) -> None:
        """Give a newly joined client the most recent position of everyone else in the same room."""
        rid = target.room_id
        room = self.rooms[rid]
        for player in self._room_players(rid):
            if player is target or player.x is None:
                continue
            await self._send_bytes(target.ws, player.movement_bytes())
        entities = room.extension_npcs + [
            z for z in room.zombies if not z.get("dead") and not z.get("hidden")
        ]
        if entities:
            packet = self._npc_move_packet_locked(entities)
            if packet:
                await self._send_bytes(target.ws, packet)
            for n in entities:
                await self._send_text(target.ws, compact_json(["hp", n["id"], n["name"], int(n.get("hp", 100))]))

    async def broadcast_movement(self, sender: Player) -> None:
        payload = sender.movement_bytes()
        for player in self._room_players(sender.room_id):
            if player is not sender:
                await self._send_bytes(player.ws, payload)

    def _expire_rooms_locked(self, now: float) -> None:
        for room in list(self.rooms.values()):
            if room.mode_id != DreamMode.id:
                continue
            for ws, deadline in list(room.reservations.items()):
                if ws.closed or deadline <= now:
                    del room.reservations[ws]
                    player = self.clients.get(ws)
                    if player and room.owner_id == player.id:
                        room.owner_id = None
            for guest, deadline in list(room.kicked_until.items()):
                if deadline <= now:
                    del room.kicked_until[guest]
            if (room.empty_since is not None and not room.reservations
                    and now - room.empty_since >= ROOM_IDLE_DESTROY_S):
                del self.rooms[room.id]

    def _cancel_reservation_locked(self, ws: web.WebSocketResponse) -> None:
        for room in self.rooms.values():
            if room.reservations.pop(ws, None) is None:
                continue
            player = self.clients.get(ws)
            if player and room.owner_id == player.id and room.owner_guest == player.guest:
                # The original host abandoned map loading. A new connection
                # from the same browser can reclaim the room during the grace.
                room.owner_id = None
                room.owner_deadline = time.monotonic() + OWNER_GRACE_S

    @staticmethod
    def _update_owner(room: Room, players: list[Player]) -> None:
        if not players:
            return
        owner = next((p for p in players if p.guest == room.owner_guest and p.id == room.owner_id), None)
        if owner is None:
            owner = next((p for p in players if p.guest == room.owner_guest), None)
        if owner is None:
            if room.owner_deadline is None or time.monotonic() < room.owner_deadline:
                return
            owner = players[0]
        if room.runtime and room.owner_guest != owner.guest:
            # Private design notes do not transfer with control of the room.
            room.runtime.clear_editor()
            room.runtime.forget()
        room.owner_id, room.owner_name = owner.id, owner.name
        room.owner_guest = owner.guest
        room.owner_deadline = None

    async def _defense_members_locked(self, room: Room, players: list[Player] | None = None) -> None:
        if players is None:
            players = self._room_players(room.id)
        self._update_owner(room, players)
        # Entity spawns also refresh the roster. Do not send member controls
        # again unless the people, owner, names or visibility really changed.
        members = [(p.id, p.name) for p in players]
        state = (room.visibility, room.owner_id, members)
        if state == room.last_members:
            return
        room.last_members = state
        event = compact_json(["room_members", room.id, *state])
        for member in players:
            await self._send_text(member.ws, event)

    async def _manage_room_locked(self, player: Player, data: list[Any]) -> None:
        room = self._room_of(player)
        if (not player.joined or room.mode_id != DreamMode.id
                or room.owner_id != player.id or room.owner_guest != player.guest):
            await self._send_text(player.ws, compact_json(["room_error", "not_owner"]))
            return
        value = data[1] if len(data) == 2 else None
        if data[0] == "room_visibility":
            if type(value) is not bool:
                await self._send_text(player.ws, compact_json(["room_error", "invalid_visibility"]))
                return
            room.visibility = "public" if value else "private"
            room.last_members = None
            if not value:
                # Existing members may keep playing, but stale reservations
                # cannot admit anyone through a previously public listing.
                room.reservations.clear()
            await self._defense_members_locked(room)
            return
        target = next((p for p in self._room_players(room.id) if p.id == value), None)
        if type(value) is not int or target is None or target is player:
            await self._send_text(player.ws, compact_json(["room_error", "invalid_target"]))
            return
        # Suppress immediate automatic reconnection to this room only.
        if target.guest != room.owner_guest:
            room.kicked_until[target.guest] = time.monotonic() + 30
        await self._leave_live_locked(target)
        await self._send_text(target.ws, compact_json(["room_kicked", room.id]))

    def _join_error(self, room: Room, player: Player) -> str | None:
        if room.runtime and not self._ai_access(player.admin_session_key):
            return "admin_required"
        if player.joined and player.room_id == room.id:
            return None
        # Admission and direct join must agree, even if privacy changed while
        # downloading the world. Hold a disconnected host's seat for reconnect.
        held = 0
        if room.mode_id == DreamMode.id:
            owner = room.owner_guest == player.guest
            if room.kicked_until.get(player.guest, 0) > time.monotonic():
                return "kicked"
            if not owner and room.visibility != "public":
                return "private"
            if not owner and room.owner_id is None and (room.owner_deadline or 0) > time.monotonic():
                held = 1
        taken = len(self._room_players(room.id)) + len(room.reservations) - int(player.ws in room.reservations)
        return "full" if taken + held >= room.max_players else None

    async def _leave_live_locked(self, player):
        self._cancel_reservation_locked(player.ws)
        if not player.joined:
            return
        room = self._room_of(player)
        player.joined = False
        player.dream_frame = None
        player.x = player.y = player.z = None
        player.room_id = 0
        await combat.leave(room, player)
        room.runtime.enqueue("player.leave", player.id)
        if room.owner_id == player.id:
            room.runtime.clear_editor()
            room.runtime.change = None
            room.owner_id = None
            room.owner_deadline = time.monotonic() + OWNER_GRACE_S
        if not self._room_players(room.id):
            room.runtime.pause()
            room.empty_since = time.monotonic()
            room.last_members = None
        else:
            await self.broadcast_roster(room.id)

    def _rooms_list_payload(self, guest, allowed):
        if not allowed:
            return []
        return [dict(id=r.id, name=r.name, modeId=DreamMode.id, modeName=DreamMode.name,
                     online=len(self._room_players(r.id)), npcCount=len(r.extension_npcs),
                     extension=bool(r.runtime.active), aiRoom=True, max=r.max_players,
                     loading=len(r.reservations), visibility=r.visibility, owner=r.owner_name,
                     ownerId=r.owner_id, isOwner=guest == r.owner_guest, info=DreamMode.info(r))
                for r in self.rooms.values() if r.visibility == "public" or guest == r.owner_guest]

    async def api_rooms(self, request):
        async with self.lock:
            allowed = self._ai_access(self._admin_session_key(request))
            return web.json_response(dict(ok=True, canCreateAI=allowed, dreamMaxRooms=DREAM_MAX_ROOMS,
                                          rooms=self._rooms_list_payload(_defense_guest(request), allowed)),
                                     headers={"Cache-Control": "private, no-store"})

    async def _lobby_locked(self, player, data):
        async def error(reason):
            await self._send_text(player.ws, compact_json(["room_error", reason]))

        if not self._ai_access(player.admin_session_key):
            return await error("admin_required")
        now = time.monotonic()
        self._expire_rooms_locked(now)
        if data[0] == "room_create":
            if len(data) != 4 or data[2] != DreamMode.id:
                return await error("invalid_mode")
            if type(data[3]) is not bool:
                return await error("invalid_visibility")
            name = data[1].strip() if isinstance(data[1], str) else None
            if name is None or (name and not self._valid_name(name)):
                return await error("invalid_name")
            if now - player.last_room_create < 2:
                return await error("slow")
            if len(self.rooms) >= DREAM_MAX_ROOMS:
                return await error("limit")
            rid = 100000 + secrets.randbelow(900000)
            while rid in self.rooms:
                rid = 100000 + secrets.randbelow(900000)
            room = Room(rid, name or f"{DreamMode.name} {rid}", DreamMode.id, owner_id=player.id,
                        owner_guest=player.guest, owner_deadline=now + SEAT_S, empty_since=now,
                        visibility="public" if data[3] else "private", runtime=runtime.RoomRuntime())
            self.rooms[rid] = room
            player.last_room_create = now
            event = ["room_created", rid, room.name]
        else:
            room = self.rooms.get(data[1]) if len(data) == 2 and type(data[1]) is int else None
            if not room:
                return await error("not_found")
            problem = self._join_error(room, player)
            if problem:
                return await error(problem)
            event = ["room_hint", room.id]
        self._cancel_reservation_locked(player.ws)
        if not player.joined or player.room_id != room.id:
            room.reservations[player.ws] = now + SEAT_S
            if room.owner_guest == player.guest and room.owner_deadline is not None:
                room.owner_id = player.id
                room.owner_deadline = room.reservations[player.ws]
        await self._send_text(player.ws, compact_json(event))

    async def _join_locked(self, player, data):
        if player.joined:
            return
        if not self._ai_access(player.admin_session_key):
            return await self._send_text(player.ws, compact_json(["error", "admin_required"]))
        self._expire_rooms_locked(time.monotonic())
        room = self.rooms.get(data[3]) if len(data) >= 4 and type(data[3]) is int else None
        error = self._join_error(room, player) if room else "bad_room"
        if error:
            return await self._send_text(player.ws, compact_json(["error", error]))
        self._cancel_reservation_locked(player.ws)
        room.empty_since = None
        player.name = data[1] if self._valid_name(data[1]) else f"玩家{player.id}"
        player.color = data[2] if type(data[2]) is int and 0 <= data[2] <= 0xffffff else 0
        player.room_id, player.joined = room.id, True
        player.mode_stats = {}
        self._update_owner(room, self._room_players(room.id))
        await self._send_text(player.ws, compact_json(["self", player.id]))
        await self._send_text(player.ws, compact_json(["room_info", room.id, DreamMode.id, DreamMode.name,
                                                       room.max_players, room.name, room.visibility, room.owner_id]))
        await self.broadcast_roster(room.id)
        await self.send_snapshots(player)
        await bridge.joined(self, room, player)
        # Original clients use this final packet as a barrier after initial state.
        await self._send_text(player.ws, compact_json(["gas_state", []]))

    async def _move_locked(self, player, data):
        if len(data) < 6 or any(type(v) is not int for v in data[1:6]):
            return
        x, y, z, yaw, air = data[1:6]
        if (not 0 <= air <= 255 or not all(-32768 <= v <= 32767 for v in (y, yaw))
                or not all(-320000 <= v < 320000 for v in (x, z))):
            return
        if (player.x, player.y, player.z, player.yaw, player.air) == (x, y, z, yaw, air):
            return
        player.x, player.y, player.z, player.yaw, player.air = x, y, z, yaw, air
        room = self._room_of(player)
        alive = combat.alive(room, player) if combat.active(room) else player.hp > 0
        if alive:
            room.runtime.enqueue("player.move", player.id, player.position())
        await self.broadcast_movement(player)

    async def _command(self, player, data):
        if not isinstance(data, list) or not data or not isinstance(data[0], str):
            return
        cmd = data[0]
        if cmd.startswith("ext_"):
            # The adapter acquires the room lock itself and launches slow requests outside it.
            return await bridge.command(self, player, data)
        async with self.lock:
            if not await self._check_ai_member_locked(player):
                return
            if cmd == "ping" and len(data) >= 2 and type(data[1]) in (int, float):
                await self._send_text(player.ws, compact_json(["pong", data[1]]))
            elif cmd == "room_list":
                rooms = self._rooms_list_payload(player.guest, self._ai_access(player.admin_session_key))
                await self._send_text(player.ws, compact_json(["room_list", rooms]))
            elif cmd in ("room_create", "room_join"):
                await self._lobby_locked(player, data)
            elif cmd == "join":
                await self._join_locked(player, data)
            elif cmd == "leave":
                await self._leave_live_locked(player)
            elif cmd in ("room_visibility", "room_kick") and player.joined:
                await self._manage_room_locked(player, data)
            elif cmd == "move" and player.joined:
                await self._move_locked(player, data)

    async def handle_ws(self, request):
        ws = web.WebSocketResponse(max_msg_size=128 * 1024, heartbeat=30)
        guest = _defense_guest(request, ws)
        await ws.prepare(request)
        player = Player(ws, self._new_id(), guest=guest, local_client=bridge.local_client(request),
                        admin_session_key=self._admin_session_key(request))
        self.clients[ws] = player
        try:
            await self._send_text(ws, compact_json(["self", player.id]))
            async for frame in ws:
                if frame.type != WSMsgType.TEXT:
                    continue
                try:
                    data = json.loads(frame.data)
                except (ValueError, RecursionError):
                    continue
                await self._command(player, data)
        finally:
            async with self.lock:
                await self._leave_live_locked(player)
                self.clients.pop(ws, None)
        return ws

    async def mode_loop(self):
        while True:
            await asyncio.sleep(.1)
            async with self.lock:
                self._expire_rooms_locked(time.monotonic())
                for player in list(self.clients.values()):
                    await self._check_ai_member_locked(player)
                for room in self.rooms.values():
                    if self._room_players(room.id):
                        # Runtime rollback is handled by bridge.tick. Adapter failures
                        # must not terminate the loop for the other rooms.
                        try:
                            await self._defense_members_locked(room)
                            await bridge.tick(self, room, .1, defer_moves=True)
                        except Exception:
                            LOG.exception("Room adapter failed for room %s", room.id)


HUB = web.AppKey("ogf.hub", CampusHub)


@web.middleware
async def same_origin(request, handler):
    origin = request.headers.get("Origin")
    if origin and origin.lower() != f"{request.scheme}://{request.host}".lower():
        raise web.HTTPForbidden()
    return await handler(request)


def create_app(*, username="admin", password=None, auto_tick=True):
    hub = CampusHub(username, os.getenv("OGF_ADMIN_PASSWORD") if password is None else password)
    app = web.Application(middlewares=[same_origin])
    app[HUB] = hub

    async def upload(request):
        return await captures.upload(hub, request)

    async def audio(request):
        return await voice.serve(hub, request)

    async def index(request):
        raise web.HTTPFound("/site/index.html")

    async def shutdown(app):
        for ws in list(hub.clients):
            await ws.close(code=1001)

    async def lifetime(app):
        task = asyncio.create_task(hub.mode_loop()) if auto_tick else None
        yield
        if task:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        if hub.extension_tasks:
            await asyncio.gather(*hub.extension_tasks, return_exceptions=True)

    app.on_shutdown.append(shutdown)
    app.cleanup_ctx.append(lifetime)
    app.router.add_get("/", index)
    app.router.add_get("/campus/ws", hub.handle_ws)
    app.router.add_get("/api/rooms", hub.api_rooms)
    app.router.add_get("/api/admin/status", hub.api_admin_status)
    app.router.add_post("/api/admin/login", hub.api_admin_login)
    app.router.add_post("/api/admin/logout", hub.api_admin_logout)
    app.router.add_post("/api/admin/dream-capture/{room}/{instance}/{revision}", upload)
    app.router.add_post("/api/admin/dream-voice/{room}/{instance}/{revision}", audio)
    if (ROOT / "site").is_dir():
        app.router.add_static("/site/", ROOT / "site")
    three = ROOT / "node_modules" / "three" / "build"
    if three.is_dir():
        app.router.add_static("/vendor/", three)
    return app


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    web.run_app(create_app(), host="127.0.0.1", port=8080)
