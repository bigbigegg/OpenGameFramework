"""Local route recovery for indoor encounters."""
import heapq
import math
from collections import deque


def position(m):
    return m["x"], m["y"], m["z"]


def plan(start, goal, surface, budget=260):
    """Weighted A* on metre cells, sampled at half steps. Return progress on timeout."""
    x, y, z = start
    gx, gy, gz = goal

    def estimate(i, h, j):
        return math.hypot(gx-x-i, gz-z-j) + 1.6*abs(h-gy)

    origin = (0, 0)
    queue = [(0, 0, origin)]
    cost, heights, via = {origin: 0}, {origin: y}, {}
    best = estimate(0, y, 0), origin
    for _ in range(budget):
        if not queue:
            break
        _, d, p = heapq.heappop(queue)
        if d > cost[p]:
            continue
        i, j = p
        h = heights[p]
        remaining = estimate(i, h, j)
        if remaining < best[0]:
            best = remaining, p
        if remaining < 1.25:
            break
        for a, b in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,1),(1,-1),(-1,-1)):
            q = i+a, j+b
            nd = d + (1.414 if a and b else 1)
            if nd >= cost.get(q, math.inf):
                continue
            mid = surface(x+i+a*.5, z+j+b*.5)
            if mid is None or abs(mid-h) > .43:
                continue
            end = surface(x+q[0], z+q[1])
            if end is None or abs(end-mid) > .43:
                continue
            cost[q], heights[q], via[q] = nd, end, p
            heapq.heappush(queue, (nd + 1.24*estimate(q[0],end,q[1]), nd, q))
    route, p = deque(), best[1]
    while p != origin:
        route.appendleft((x+p[0], z+p[1]))
        p = via[p]
    return route
