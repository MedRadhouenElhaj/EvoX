"""Woodland kit: one GLB of named pieces, instanced by the game. Ground follows src/data/map.json."""
import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from common import *

V = Vector
MAP = json.load(open(os.path.join(ROOT, 'src', 'data', 'map.json')))


def lumpy(seed, amt, freq=1.6):
    o = V((seed * 7.3, seed * 3.1, seed * 5.7))
    return lambda p: p * (1 + amt * noise.noise(p * freq + o))


def leaf_col(lo, hi, z0, z1, seed=0):
    a, b = rgb(lo), rgb(hi)
    def f(p):
        t = (p.z - z0) / (z1 - z0) + .25 * noise.noise(p * 3 + V((seed, 0, 0)))
        return mix(a, b, t)
    return f


def trunk(me, h, r, lean=0, roots=4, col=None):
    col = col or grad('#4a2c20', '#8f5e3a', 0, h)
    me.tube([(0, 0, -.1), (0, 0, .25), (lean * .4, 0, h * .55), (lean, 0, h)], [r * 1.35, r, r * .75, r * .6], col, seg=9)
    for i in range(roots):
        a = 2 * math.pi * i / roots + .4
        c, s = math.cos(a), math.sin(a)
        me.tube([(c * r * .5, s * r * .5, .4), (c * r * 1.6, s * r * 1.6, .12), (c * r * 2.5, s * r * 2.5, -.06)], [r * .45, r * .32, .03], col, seg=5)


def trees():
    me = Mesh()
    trunk(me, 1.9, .26)
    c = leaf_col('#1f7a4a', '#8fe05a', 1.4, 3.9)
    for i, (x, y, z, r) in enumerate(((0, 0, 2.7, 1.15), (.75, .2, 2.25, .75), (-.7, -.25, 2.3, .8), (.1, -.7, 2.2, .7), (-.1, .65, 2.35, .75), (.1, .05, 3.4, .7))):
        me.ico(c, (x, y, z), (r, r, r * .82), sub=2, smooth=True, deform=lumpy(i + 1, .28))
    me.object('tree_a')
    me = Mesh()
    trunk(me, 1.3, .2)
    c = leaf_col('#0f5f55', '#4fcf8f', .8, 4.2, 4)
    for i in range(4):
        z, r = .95 + i * .8, 1.25 - i * .27
        n = 11
        vs = [V((0, 0, z + 1.25))]
        for k in range(n * 2):
            a = math.pi * k / n
            q = r * (1 if k % 2 == 0 else .8)
            vs.append(V((math.cos(a) * q, math.sin(a) * q, z - (.14 if k % 2 == 0 else 0))))
        vs.append(V((0, 0, z + .18)))
        L = 2 * n
        fs = [[0, 1 + k, 1 + (k + 1) % L] for k in range(L)] + [[L + 1, 1 + (k + 1) % L, 1 + k] for k in range(L)]
        me.add(vs, fs, c, smooth=False)
    me.object('tree_b')
    me = Mesh()
    trunk(me, 2.4, .17, .35, 3, grad('#cdb9a0', '#f5ead6', 0, 2.4))
    c = leaf_col('#e0752a', '#ffd85a', 1.8, 4.0, 9)
    for i, (x, y, z, r) in enumerate(((.35, 0, 3.0, .85), (.95, .15, 2.55, .5), (-.25, -.2, 2.6, .55), (.4, .1, 3.6, .55))):
        me.ico(c, (x, y, z), (r, r, r * 1.05), sub=2, smooth=True, deform=lumpy(i + 12, .3))
    me.object('tree_c')


def rocks():
    def rock(name, parts, lo='#5f6b82', hi='#b9c4d2', moss='#7fc04a'):
        me = Mesh()
        a, b, mo = rgb(lo), rgb(hi), rgb(moss)
        top = max(p[2] + p[5] for p in parts)
        def col(p):
            t = p.z / top
            c = mix(a, b, t)
            return mix(c, mo, .85) if t > .72 + .25 * noise.noise(p * 2.3) else c
        for i, (x, y, z, rx, ry, rz) in enumerate(parts):
            me.ico(col, (x, y, z), (rx, ry, rz), rot=(0, 0, i * 50), sub=2, deform=lumpy(len(name) + i * 3 + ord(name[-1]), .45, 1.3))
        me.object(name)
    rock('rock_a', [(0, 0, .45, 1, .85, .75), (.7, .4, .2, .45, .4, .4)])
    rock('rock_b', [(0, 0, .9, .85, .8, 1.5), (-.5, .35, .4, .55, .6, .75), (.5, -.35, .3, .5, .5, .5)])
    rock('rock_c', [(0, 0, .25, .95, 1.0, .42), (.55, -.4, .2, .4, .45, .3)])
    rock('boundary', [(0, 0, 1.6, 2.6, 2.0, 2.6), (1.9, .3, .9, 1.4, 1.5, 1.9), (-1.8, -.2, 1.0, 1.5, 1.6, 1.8)], '#4f5a70', '#a3aebf', '#5aa84a')


def shrubs():
    me = Mesh()
    c = leaf_col('#2a8f4a', '#a5e65a', 0, .95)
    for i, (x, y, z, r) in enumerate(((0, 0, .4, .55), (.42, .1, .3, .4), (-.35, .2, .3, .42))):
        me.ico(c, (x, y, z), (r, r, r * .85), sub=2, smooth=True, deform=lumpy(i + 3, .3, 2))
    # White blossom clusters: paired red berries read as eyes from the game camera.
    for i in range(16):
        a = i * 2.4
        me.ball('#fff3d6' if i % 3 else '#ffb3cf', (math.cos(a) * .46, math.sin(a) * .42, .48 + .3 * math.sin(i * 2.7)), .045, seg=5, ring=4)
    me.object('shrub_a')
    me = Mesh()
    for i in range(11):
        a = i * 2.39996
        r = .5 + .15 * (i % 3)
        h = .75 - .04 * i
        d = V((math.cos(a), math.sin(a), 0))
        me.tube([V((0, 0, 0)), d * r * .45 + V((0, 0, h)), d * r + V((0, 0, h * .7)), d * r * 1.35 + V((0, 0, h * .28))], [.05, .11, .09, 0], grad('#1b7a5a', '#5fe0a0', 0, .8), seg=5, flat=.25)
    me.object('shrub_b')


def small():
    rnd = random.Random(3)
    me = Mesh()
    for i in range(9):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(.02, .2)
        x, y, h = math.cos(a) * r, math.sin(a) * r, rnd.uniform(.2, .42)
        me.tube([(x, y, 0), (x * 1.7, y * 1.7, h * .6), (x * 2.7, y * 2.7, h)], [.028, .02, 0], grad('#4aa03a', '#c5ee6a', 0, .4), seg=3)
    me.object('grass')
    me = Mesh()
    for i, c in enumerate(('#ffffff', '#ffd84a', '#ff8fc8', '#ffffff', '#c58bff')):
        a = i * 1.26
        x, y, h = math.cos(a) * .22, math.sin(a) * .22, .26 + .05 * (i % 3)
        me.tube([(x * .7, y * .7, 0), (x, y, h)], .014, '#4aa03a', seg=3)
        for k in range(5):
            b = k * 1.2566
            me.ball(c, (x + math.cos(b) * .055, y + math.sin(b) * .055, h), (.042, .042, .018), seg=6, ring=4)
        me.ball('#ff9a2a', (x, y, h + .015), .032, seg=6, ring=4)
    me.object('flowers')
    me = Mesh()
    for i in range(8):
        a, r = i * 2.4, .1 + .04 * i
        x, y, h = math.cos(a) * r, math.sin(a) * r, 1.0 + .35 * ((i * 7) % 5) / 5
        me.tube([(x, y, -.5), (x * 1.1, y * 1.1, h * .6), (x * 1.35, y * 1.35, h)], [.03, .025, .006], grad('#2f8f5a', '#a8e06a', -.1, 1.2), seg=4)
        if i % 2 == 0:
            me.tube([(x * 1.25, y * 1.25, h * .8), (x * 1.32, y * 1.32, h * .98)], [.05, .045], '#8a4a24', seg=6)
    me.object('reeds')
    me = Mesh()
    for x, y, r, a0 in ((0, 0, .5, .3), (.75, .35, .32, 2), (-.4, .65, .26, 4)):
        n = 12
        vs = [V((x, y, .03))] + [V((x + math.cos(a0 + .35 + 5.6 * k / n) * r, y + math.sin(a0 + .35 + 5.6 * k / n) * r, .045)) for k in range(n + 1)]
        me.add(vs, [[0, k + 1, k + 2] for k in range(n)], '#3fb35a', smooth=False)
    for k in range(7):
        b = k * .9
        me.ball('#ff9ad0', (.12 + math.cos(b) * .1, .1 + math.sin(b) * .1, .12), (.05, .05, .1), rot=(math.sin(b) * -35, math.cos(b) * 35, 0), seg=6, ring=4)
    me.ball('#ffe14a', (.12, .1, .12), .05, seg=6, ring=5)
    me.object('lily')
    me = Mesh()
    for x, y, h, r in ((0, 0, .42, .24), (.24, .12, .26, .15), (-.16, .2, .2, .12)):
        me.tube([(x, y, 0), (x * 1.05, y * 1.05, h)], [r * .38, r * .28], '#fff2d8', seg=7)
        me.ball(lambda p, z=h: rgb('#e8fff6') if noise.noise(p * 11) > .28 else mix(rgb('#12a08a'), rgb('#5affd0'), (p.z - z) / .15), (x, y, h), (r, r, r * .75), seg=12, ring=8, mat='gloss', deform=lambda p: V((p.x, p.y, max(p.z, -.12))))
    me.object('mushroom')
    me = Mesh()
    me.ico(grad('#8a7a64', '#d9c7a4', -.05, .1), (0, 0, 0), (.42, .34, .09), sub=2, deform=lumpy(5, .3))
    me.object('path_stone')
    me = Mesh()
    me.tube([(0, 0, -.1), (.1, 0, 1.0), (.4, .05, 1.9), (1.0, .05, 2.3)], [.2, .14, .1, .02], grad('#2c1a30', '#6a4a70', 0, 2), seg=7)
    me.tube([(.1, 0, 1.0), (-.3, .1, 1.6), (-.7, .1, 1.8)], [.1, .07, .02], '#5a3a60', seg=6)
    hub = V((.18, .02, 1.45))
    ends = [V((1.0, .05, 2.28)), V((-.68, .1, 1.78)), V((-.5, 0, .5)), V((.85, 0, .7)), V((1.15, .05, 1.5))]
    for e in ends:
        me.tube([hub, e], .012, '#f3e6ff', seg=3)
    for k in (.35, .62, .88):
        ring = [hub.lerp(e, k) for e in (ends[0], ends[1], ends[2], ends[3], ends[4], ends[0])]
        me.tube(ring, .01, '#f3e6ff', seg=3)
    me.object('web_post')


def landmarks():
    bark = leaf_col('#4a2c20', '#a87446', 0, 3)
    me = Mesh()
    sx, sy = MAP['stump']['x'] - MAP['hollow']['x'], -(MAP['stump']['z'] - MAP['hollow']['z'])
    pts = [(0, -.2), (.1, 0), (1.0, 2.0), (1.9, 1.7)]
    vs, fs, n = [], [], 22
    prof = [(2.5, -.1), (2.0, .35), (1.72, 1.1), (1.62, 2.1), (1.72, 2.6), (1.45, 2.62), (1.3, 2.2)]
    for r, z in prof:
        for k in range(n):
            a = 2 * math.pi * k / n
            q = r * (1 + .09 * math.sin(a * 5) * (1.2 - z / 3))
            vs.append(V((sx + math.cos(a) * q, sy + math.sin(a) * q, z + (.22 * math.sin(a * 3 + 1) if z > 2 else 0))))
    for j in range(len(prof) - 1):
        for k in range(n):
            a, b = j * n + k, j * n + (k + 1) % n
            fs.append([a, b, b + n, a + n])
    fs.append([(len(prof) - 1) * n + k for k in range(n)])
    me.add(vs, fs, lambda p: mix(rgb('#e8b878'), rgb('#c08a50'), noise.noise(p * 4) + .5) if math.hypot(p.x - sx, p.y - sy) < 1.5 and p.z > 1.9 else bark(p))
    # Glowing den mouth facing the clearing.
    d = V((-sx, -sy, 0)).normalized()
    m = Matrix.LocRotScale(V((sx, sy, .62)) + d * 1.72, d.to_track_quat('Z', 'Y'), V((.8, .62, .16)))
    me.ball('#1c0f14', bone=None, seg=16, ring=8, m=m)
    for k in range(9):
        a = math.radians(-10 + 25 * k)
        me.ball('#8fffd0', V((sx, sy, .62)) + d * 1.82 + V((-d.y, d.x, 0)) * math.cos(a) * .95 + V((0, 0, math.sin(a) * .8)), .06, seg=6, ring=5, mat='gloss')
    for i in range(7):
        a = i * .9 + .2
        c, s = math.cos(a), math.sin(a)
        L = 3.3 + 1.1 * ((i * 5) % 3)
        me.tube([(sx + c * 1.6, sy + s * 1.6, .5), (sx + c * 2.6 - s * .3, sy + s * 2.6 + c * .3, .2), (sx + c * L * .85 + s * .3, sy + s * L * .85 - c * .3, .1), (sx + c * L, sy + s * L, -.08)], [.42, .27, .16, .04], bark, seg=7)
    for i, (x, y, z, r) in enumerate(((-.9, .8, 2.7, .75), (.8, 1.0, 2.75, .6), (0, 1.35, 2.9, .7))):
        me.ico(leaf_col('#2a8f4a', '#a5e65a', 2.2, 3.5), (sx + x, sy + y, z), r, sub=2, smooth=True, deform=lumpy(i + 30, .3))
    me.object('root_hollow')

    thorn = grad('#2a1626', '#8a3a5a', 0, 3)
    me = Mesh()
    rnd = random.Random(11)
    for i in range(6):
        a = i * 1.05
        x, y = math.cos(a) * .5, math.sin(a) * .5
        h = 1.5 + .9 * rnd.random()
        P = [V((x, y, -.1)), V((x * 1.9, y * 1.9, h * .45)), V((x * 1.4, y * 1.4, h * .85)), V((x * .2 + .3, y * .2, h))]
        me.tube(P, [.17, .13, .09, 0], thorn, seg=6)
        for p in P[1:3]:
            for s in (1, -1):
                e = V((s * .28 + x * .3, y * .5 * s, .2))
                me.tube([p, p + e], [.055, 0], '#ff5a6e', seg=4)
    me.object('arena_thorn')
    me = Mesh()
    for s in (1, -1):
        P = [V((s * 3.4, 0, -.2)), V((s * 3.9, 0, 1.8)), V((s * 3.2, 0, 3.6)), V((s * 1.6, 0, 4.7)), V((s * .1, 0, 4.4)), V((s * -.2, 0, 3.8))]
        me.tube(P, [.6, .48, .38, .26, .16, 0], grad('#2a1626', '#8a3a5a', 0, 4.8), seg=9)
        for i in range(1, 5):
            for k in (1, -1):
                o = V((s * (.75 if k > 0 else -.35), .35 * k, .55))
                me.tube([P[i], P[i] + o], [.14, 0], '#ff5a6e', seg=5)
    me.object('arena_arch')
    me = Mesh()
    me.tube([(0, 0, -.3), (.2, 0, 2.5), (-.3, .1, 5.5), (.3, 0, 8.4), (1.0, 0, 9.6)], [1.3, .85, .6, .3, 0], grad('#2a1626', '#a04a6a', 0, 9), seg=10)
    for i in range(12):
        z, a = 1.6 + i * .58, i * 2.4
        k = 1.9 - i * .11
        c, s = math.cos(a), math.sin(a)
        me.tube([(0, 0, z), (c * k * .6, s * k * .6, z + .35), (c * k, s * k, z + 1.0)], [.24, .14, 0], grad('#5a2a44', '#ff5a6e', 1.5, 8.5), seg=6)
    me.object('arena_spire')
    me = Mesh()
    bone = '#f3e6cc'
    for i in range(4):
        y = i * .32
        for s in (1, -1):
            me.tube([(0, y, .12), (s * .42, y, .5), (s * .34, y, .95), (s * .1, y - .02, 1.05 - .08 * i)], [.05, .05, .04, .01], bone, seg=5)
    me.tube([(0, -.3, .1), (0, 1.3, .1)], [.07, .04], bone, seg=6)
    me.ball(bone, (0, -.55, .22), (.26, .34, .22), seg=10, ring=8)
    for s in (1, -1):
        me.ball('#2a1626', (s * .11, -.78, .27), (.07, .06, .08), seg=8, ring=6)
    me.object('bones')


def regions():
    # Ember Flats
    me = Mesh()
    bark = grad('#120c10', '#4a3236', 0, 2.6)
    me.tube([(0, 0, -.1), (.05, 0, .9), (-.12, .05, 1.8), (.1, 0, 2.7)], [.27, .19, .13, .02], bark, seg=7)
    for a, z, k in ((.4, 1.0, .9), (2.3, 1.35, .8), (4.2, 1.6, .7), (5.4, 1.95, .5)):
        c, s = math.cos(a), math.sin(a)
        me.tube([(0, 0, z), (c * k * .55, s * k * .55, z + .3), (c * k, s * k, z + .85)], [.1, .07, 0], bark, seg=5)
    for i in range(5):
        a, z = i * 1.9, .25 + i * .32
        me.ico('#ff8a1f', (math.cos(a) * .2, math.sin(a) * .2, z), (.06, .06, .12), sub=1, mat='gloss')
    me.object('charred')
    me = Mesh()
    n = 11
    vs, fs = [], []
    prof = [(1.15, -.1), (.86, .3), (.6, .72), (.44, .95), (.3, .8)]
    for j, (r, z) in enumerate(prof):
        for k in range(n):
            a = 2 * math.pi * k / n
            q = r * (1 + .12 * math.sin(k * 2.7 + j))
            vs.append(V((math.cos(a) * q, math.sin(a) * q, z)))
    for j in range(len(prof) - 1):
        for k in range(n):
            a, b = j * n + k, j * n + (k + 1) % n
            fs.append([a, b, b + n, a + n])
    me.add(vs, fs, lambda p: mix(rgb('#241a22'), rgb('#7a4a44'), p.z), smooth=False)
    me.ball('#ffb52e', (0, 0, .78), (.34, .34, .08), seg=11, ring=4, mat='gloss')
    for i in range(4):
        a = i * 1.6 + .4
        me.tube([(math.cos(a) * .42, math.sin(a) * .42, .96), (math.cos(a) * .72, math.sin(a) * .72, .55), (math.cos(a) * 1.0, math.sin(a) * 1.0, .16)], [.05, .07, .04], '#ff6a1a', seg=4, mat='gloss')
    me.object('vent')
    me = Mesh()
    for i in range(6):
        a, h = i * 1.1, .5 + .28 * ((i * 3) % 4)
        c, s = math.cos(a) * .24, math.sin(a) * .24
        me.tube([(c, s, -.05), (c * 1.9, s * 1.9, h * .8), (c * 2.2, s * 2.2, h)], [.14, .12, 0], grad('#a31b1b', '#ffc04a', 0, 1.1), seg=5, smooth=False, mat='gloss')
    me.object('crystal')
    me = Mesh()
    rnd = random.Random(5)
    for b in range(3):
        a, p = b * 2.1 + .3, V((0, 0, .02))
        for i in range(4):
            a += rnd.uniform(-.7, .7)
            q = p + V((math.cos(a), math.sin(a), 0)) * rnd.uniform(.35, .6)
            me.tube([p, q], [.09 - i * .018, .072 - i * .018], '#ff7a1a', seg=4, flat=.35, mat='gloss')
            p = q
    me.object('crack')
    # Gale Heights
    me = Mesh()
    z, x = 0, 0
    for i, (r, h) in enumerate(((.95, .8), (.78, .75), (.86, .7), (.6, .65), (.7, .5))):
        me.ico(lambda p, i=i: mix(rgb('#8f94b8') if i % 2 else rgb('#a7a9c9'), rgb('#f1ecff'), noise.noise(p * 2) + .45), (x, .06 * (i % 2), z + h * .5), (r, r * .9, h * .62), rot=(0, 0, i * 40), sub=2, deform=lumpy(i + 21, .3, 1.4))
        z += h * .86
        x += .1
    me.ico('#d8f08a', (x - .06, 0, z + .06), (.52, .48, .16), sub=2, deform=lumpy(8, .4))
    me.object('pillar')
    me = Mesh()
    for x, y, h, t in ((0, 0, .85, 0), (.26, .16, .6, .5), (-.2, .22, .48, 1)):
        me.tube([(x, y, 0), (x + .03, y, h)], .018, '#7fae6a', seg=4)
        for k in range(4):
            a = k * math.pi / 2 + t
            m = Matrix.Translation(V((x + .03, y - .02, h))) @ Euler((math.radians(-35), 0, 0)).to_matrix().to_4x4() @ Euler((0, a, 0)).to_matrix().to_4x4()
            me.fan([(0, 0), (.05, .15), (.17, .16), (.12, .04)], .012, '#ffffff' if k % 2 else '#ffc84a', m=m)
        me.ball('#ff8a5a', (x + .03, y - .05, h), .03, seg=6, ring=4)
    me.object('windflower')
    me = Mesh()
    rnd = random.Random(9)
    for i in range(7):
        a, r, h = i * .9, .05 + .02 * i, rnd.uniform(.4, .75)
        c, s = math.cos(a) * r, math.sin(a) * r
        me.tube([(c, s, 0), (c * 2, s * 2, h * .6), (c * 3.4 + .1, s * 3.4, h)], [.02, .022, 0], grad('#a9b98a', '#fffbe6', 0, .6), seg=3)
    me.object('plume')


def seg_dist(x, z, path):
    best = 1e9
    for (ax, az), (bx, bz) in zip(path, path[1:]):
        dx, dz = bx - ax, bz - az
        t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)))
        best = min(best, math.hypot(x - ax - dx * t, z - az - dz * t))
    return best


def ground():
    """Colours and pond bed only. The simulation treats walkable land as flat."""
    size, n = 101, 184
    vs, fs, cs = [], [], []
    P = MAP['pond']
    C = {k: rgb(v) for k, v in dict(g1='#55a548', g2='#83c456', path='#d9b87a', hollow='#79cf8c', grove='#b5d84a', thicket='#6a5a8a', rock='#a9ad9a', arena='#8a5a5a', ember='#4a3134', gale='#cfd6b8', meadow='#a8dc5a', sand='#ecd9a0', deep='#1c6a8a', far='#3f9a4f').items()}
    for j in range(n + 1):
        for i in range(n + 1):
            x, z = -size + 2 * size * i / n, -size + 2 * size * j / n
            nz = noise.noise(V((x * .13, z * .13, 0)))
            fine = noise.noise(V((x * .6, z * .6, 5)))
            c = mix(C['g1'], C['g2'], .5 + nz * .9 + fine * .3)
            def zone(name, k, soft=3.0):
                q = MAP['dens'][{'den_s': 'salamander', 'den_m': 'moth'}[k]] if k.startswith('den_') else MAP[k]
                d = math.hypot(x - q['x'], z - q['z']) + fine * 1.4
                return max(0, min(1, (q['r'] + 1 - d) / soft)), C[name]
            for name, k, amt in (('grove', 'grove', .75), ('thicket', 'thicket', .8), ('rock', 'rocks', .8), ('hollow', 'hollow', .9), ('hollow', 'haven', .9), ('ember', 'ember', .92), ('gale', 'gale', .85), ('meadow', 'meadow', .7), ('ember', 'den_s', .8), ('gale', 'den_m', .7)):
                t, q = zone(name, k)
                c = mix(c, q, t * amt)
            t, q = zone('arena', 'arena', 2)
            pd = min(seg_dist(x, z, p) for p in MAP['paths']) + fine * .5
            c = mix(c, C['path'], max(0, min(1, (1.95 - pd) / 1.7)) * .85)
            c = mix(c, q, t * .85)
            e = math.hypot((x - P['x']) / P['rx'], (z - P['z']) / P['rz'])
            isl = math.hypot(x - P['x'], z - P['z']) - P['islandR']
            h = 0
            if e < 1.12:
                c = mix(c, C['sand'], (1.12 - e) / .1)
            if e < 1:
                t = min(1, (1 - e) / (1 - P['deep']))
                h = -.35 * t - (max(0, P['deep'] - e) * 3.2)
                c = mix(C['sand'], C['deep'], (1 - e) / .55)
                if isl < 1.6:
                    k = max(0, min(1, isl / 1.6))
                    h *= k
                    c = mix(C['g2'], c, k)
            edge = max(abs(x), abs(z)) - MAP['bound']
            if edge > 0:
                h += edge * .22 * (1 + nz)
                c = mix(c, C['far'], edge / 6)
            vs.append(V((x, -z, h)))
            cs.append(c)
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            fs.append([a, a + n + 1, a + n + 2, a + 1])
    me = Mesh()
    me.add(vs, fs, '#ffffff')
    me.c = cs
    me.object('ground')


reset()
ground(); trees(); rocks(); shrubs(); small(); landmarks(); regions()
# Laid out in rows in the .blend for editing; exported with every piece at the origin.
export('environment', animated=False)
shots = os.environ.get('EVOX_SHOTS')
x = 0
for o in list(bpy.context.scene.objects):
    if o.name == 'ground':
        o.location = (0, 0, -20)
        continue
    w = max(o.dimensions.x, o.dimensions.y)
    o.location.x = x + w / 2
    x += w + 1
save('environment')
if shots:
    preview(os.path.join(shots, 'env.png'), 1400, (x / 2, 0, 2), x * 1.35, 0, 14, bg=1, fov=44)
    bpy.data.objects['ground'].location = (0, 0, 0)
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.name != 'ground':
            o.hide_render = True
    preview(os.path.join(shots, 'ground.png'), 500, (0, 0, 0), 270, 0, 88, bg=1, fov=46)
