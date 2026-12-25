"""Slime core, shared rig, five feature sets and the 36 forms assembled from them.

Usage: blender -b --factory-startup --python player.py -- [form ...]
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from common import *

BONES = {
    'root': (None, (0, 0, 0)),
    'body': ('root', (0, 0, 0)),
    'eyes': ('body', (0, -.5, .52)),
    'shell_root': ('body', (0, .1, .55)),
    'fin_L': ('body', (.5, .02, .42)),
    'fin_R': ('body', (-.5, .02, .42)),
    'crest_root': ('body', (0, .05, .9)),
    'jaw_root': ('body', (0, -.52, .34)),
    'smile': ('body', (0, -.6, .3)),
    'maw': ('body', (0, -.4, .3)),
    'back_root': ('body', (0, .4, .5)),
}
BRANCHES = ('armored', 'amphibious', 'venomous', 'ember', 'winged')
# Which two feature sets each hybrid carries; also decides its ability clips.
PARTS = {'tideshell': ('armored', 'amphibious'), 'mirefang': ('amphibious', 'venomous'), 'thornshell': ('armored', 'venomous'),
         'magmashell': ('armored', 'ember'), 'galehorn': ('armored', 'winged'), 'steamfin': ('amphibious', 'ember'), 'skyfin': ('amphibious', 'winged'),
         'hexflame': ('venomous', 'ember'), 'duskwing': ('venomous', 'winged'), 'cinderwing': ('ember', 'winged')}
FORMS = ['slime'] + [b + k for b in BRANCHES for k in '123'] + [h + k for h in PARTS for k in ('', '3')]
base = lambda form: form.rstrip('123')
parts = lambda form: PARTS.get(base(form)) or (() if form == 'slime' else (base(form),))
apex = lambda form: form.endswith('3')


def skin(p):
    """Unit sphere direction -> slime surface."""
    p = p.normalized()
    z = p.z
    r = .62
    if z < 0:
        # Flat puddle base: the skirt reaches the ground at 60% down the sphere.
        t = min(1, -z / .6)
        flare = 1 + .32 * t * t
        return Vector((p.x * r * flare, p.y * r * flare, .3 * (1 - t)))
    pinch = 1 - .1 * z * z
    return Vector((p.x * r * pinch, p.y * r * pinch, .3 + z * .66))


def at(az, el, off=0.0):
    """Surface point and outward normal. az 0 = front, + = slime's left (+X)."""
    a, e = math.radians(az), math.radians(el)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    p = skin(d)
    n = Vector((d.x / .62, d.y / .62, d.z / .62)).normalized()
    return p + n * off, n


def orient(p, n, roll=0, scale=1):
    """Matrix with local +Z along the normal."""
    q = n.to_track_quat('Z', 'Y') @ Euler((0, 0, math.radians(roll))).to_quaternion()
    s = (scale,) * 3 if isinstance(scale, (int, float)) else scale
    return Matrix.LocRotScale(p, q, Vector(s))


def patch(me, az0, az1, el0, el1, off, thick, col, rim, bone, nu=8, nv=5, bulge=.03):
    """Thick curved plate following the slime surface."""
    vs, fs = [], []
    for layer in (0, 1):
        for j in range(nv + 1):
            for i in range(nu + 1):
                u, v = i / nu, j / nv
                h = off + (thick + bulge * math.sin(u * math.pi) * math.sin(v * math.pi) if layer else 0)
                edge = .035 * layer
                vs.append(at(az0 + (az1 - az0) * (edge + u * (1 - 2 * edge)), el0 + (el1 - el0) * (edge + v * (1 - 2 * edge)), h)[0])
    N = (nu + 1) * (nv + 1)
    idx = lambda l, i, j: l * N + j * (nu + 1) + i
    for j in range(nv):
        for i in range(nu):
            fs.append([idx(1, i, j), idx(1, i + 1, j), idx(1, i + 1, j + 1), idx(1, i, j + 1)])
            fs.append([idx(0, i, j), idx(0, i, j + 1), idx(0, i + 1, j + 1), idx(0, i + 1, j)])
    for i in range(nu):
        fs.append([idx(0, i, 0), idx(0, i + 1, 0), idx(1, i + 1, 0), idx(1, i, 0)])
        fs.append([idx(0, i + 1, nv), idx(0, i, nv), idx(1, i, nv), idx(1, i + 1, nv)])
    for j in range(nv):
        fs.append([idx(0, 0, j + 1), idx(0, 0, j), idx(1, 0, j), idx(1, 0, j + 1)])
        fs.append([idx(0, nu, j), idx(0, nu, j + 1), idx(1, nu, j + 1), idx(1, nu, j)])
    o = len(me.v)
    me.add(vs, fs, col, bone)
    # Lighter rim reads as a layered edge from the gameplay camera.
    r = rgb(rim)
    for l in (0, 1):
        for i in range(nu + 1):
            for j in (0, nv):
                me.c[o + idx(l, i, j)] = r
        for j in range(nv + 1):
            for i in (0, nu):
                me.c[o + idx(l, i, j)] = r


def core(me, form):
    lo, hi = {
        'armored3': ('#8a3a12', '#ffc86a'), 'amphibious3': ('#0b3fa8', '#58e0ff'), 'venomous3': ('#4a1a86', '#c8f24a'), 'ember3': ('#5a0d12', '#ff7a2a'), 'winged3': ('#6a5ad0', '#f0e6ff'),
        'tideshell': ('#0b7f8f', '#8ff7d0'), 'mirefang': ('#3a3fae', '#86e8e0'), 'thornshell': ('#5a2a86', '#d9b2ff'),
        'magmashell': ('#7a1c10', '#ffa03a'), 'galehorn': ('#a8763a', '#fff0c4'), 'steamfin': ('#2a6f9a', '#ffc7a8'), 'skyfin': ('#4a9ae0', '#eafaff'),
        'hexflame': ('#3a0f5a', '#ff6ad0'), 'duskwing': ('#2f2a6e', '#b9a4ff'), 'cinderwing': ('#b8321a', '#ffe07a'),
        'ember': ('#a3261a', '#ffb24a'), 'winged': ('#7f86e0', '#ece6ff'),
    }.get(form) or {
        'tideshell': ('#0a4a8a', '#5af0c8'), 'mirefang': ('#1f1a7a', '#5af0a0'), 'thornshell': ('#2f0f56', '#c07aff'),
        'magmashell': ('#3a0a0c', '#ff6a1a'), 'galehorn': ('#7a4a1a', '#ffe28a'), 'steamfin': ('#123f7a', '#ff9a7a'), 'skyfin': ('#1f5fd0', '#d0f6ff'),
        'hexflame': ('#1f0638', '#ff3aa8'), 'duskwing': ('#15123f', '#8f7aff'), 'cinderwing': ('#8a1010', '#ffd23a'),
        'ember': ('#a3261a', '#ffb24a'), 'winged': ('#7f86e0', '#ece6ff'),
        'slime': ('#0c8f78', '#7dffc4'), 'armored': ('#17896b', '#9af7a8'), 'amphibious': ('#0a7fa3', '#6df5ee'), 'venomous': ('#1f8a6b', '#a8f27a'),
    }[base(form)]
    me.ball(grad(lo, hi, 0, .95), bone='body', seg=36, ring=22, mat='jelly', deform=skin)
    # Eyes sit proud of the surface so they stay readable at phone size.
    for s in (1, -1):
        p, n = at(24 * s, 22, .005)
        me.ball('#0b1a22', bone='eyes', seg=14, ring=10, mat='gloss', m=orient(p, n, 0, (.095, .125, .055)))
        q = p + n * .05 + Vector((.028, 0, .04))
        me.ball('#ffffff', q, .03, bone='eyes', seg=8, ring=6, mat='gloss')
        p, n = at(43 * s, 3, .0)
        me.ball('#ff8f9e', bone='body', seg=10, ring=6, mat='palette', m=orient(p, n, 0, (.06, .035, .014)))
    pts = []
    for i in range(9):
        a = -13 + 26 * i / 8
        pts.append(at(a, 2 - 6 * math.cos(math.radians(a * 6.5)), .012)[0])
    # The mouth rests small inside the jelly; clips swell it out through the surface.
    def throat(p):
        r = math.hypot(p.x, p.z - .3) / .05
        return rgb('#ff8fa6') if r > .93 else mix(rgb('#1c0410'), rgb('#8f1f42'), (r - .25) / .6)
    me.ball(throat, (0, -.4, .3), (.05, .05, .05), rot=(90, 0, 0), bone='maw', seg=22, ring=16)
    me.ball('#ff6f92', (0, -.437, .277), (.027, .016, .016), bone='maw', seg=12, ring=6)
    me.tube(pts, [.008] + [.018] * 7 + [.008], '#0b1a22', bone='smile', seg=6, mat='gloss')


def armored(me, stage, pal=('#e07a2f', '#a8481c', '#ffd08a')):
    warm, dark, rim = pal
    g = grad(dark, warm, .2, 1.0)
    if stage == 1:
        patch(me, 100, 260, 8, 40, .02, .06, g, rim, 'shell_root', 12, 4)
        patch(me, 115, 245, 38, 74, .05, .06, g, rim, 'shell_root', 10, 4)
        for s in (1, -1):
            patch(me, 66 * s if s > 0 else -96, 96 if s > 0 else -66, 5, 36, .015, .05, g, rim, 'shell_root', 5, 4)
        p, n = at(0, 66, .0)
        me.tube([p, p + Vector((0, -.05, .13)), p + Vector((0, -.13, .2))], [.09, .055, 0], grad(warm, rim, .9, 1.15), 'shell_root')
        return
    for k, (e0, e1, off) in enumerate(((-6, 24, .03), (20, 48, .07), (44, 78, .11))):
        patch(me, 82 + k * 7, 278 - k * 7, e0, e1, off, .08, g, rim, 'shell_root', 14, 4, .05)
    for s in (1, -1):
        a = (50, 84) if s > 0 else (-84, -50)
        patch(me, *a, -4, 34, .03, .08, g, rim, 'shell_root', 6, 4, .04)
        # Pauldron spikes widen the silhouette.
        p, n = at(86 * s, 28, .08)
        me.tube([p, p + n * .16 + Vector((0, -.05, .05)), p + n * .28 + Vector((0, -.16, .12))], [.1, .06, 0], grad(warm, rim, .5, .85), 'shell_root')
    for az, el, h in ((180, 14, .22), (180, 38, .24), (180, 64, .22), (148, 30, .18), (212, 30, .18)):
        p, n = at(az, el, .12)
        me.tube([p, p + n * h * .6, p + n * h + Vector((0, .02, .03))], [.075, .042, 0], rim, 'shell_root', seg=6)
    # Ram plate and horn: the charge silhouette.
    patch(me, -34, 34, 44, 72, .03, .09, g, rim, 'shell_root', 7, 4, .05)
    p, n = at(0, 54, .08)
    me.tube([p, p + Vector((0, -.17, .07)), p + Vector((0, -.32, .2)), p + Vector((0, -.38, .36))], [.13, .095, .055, 0], grad(warm, '#fff0c9', .85, 1.2), 'shell_root', seg=9)
    if stage < 3:
        return
    # Apex: twin tusk horns, a tall ridge and great shoulder blades.
    for s in (1, -1):
        p, n = at(40 * s, 50, .06)
        me.tube([p, p + Vector((.13 * s, -.06, .1)), p + Vector((.2 * s, -.2, .28)), p + Vector((.13 * s, -.34, .46))], [.11, .09, .055, 0], grad(warm, '#fff0c9', .8, 1.25), 'shell_root', seg=9)
        for az, h in ((104, .42), (132, .36)):
            p, n = at(az * s, 30, .1)
            me.tube([p, p + n * h * .55 + Vector((0, .02, .08)), p + n * h + Vector((0, .06, .26))], [.12, .075, 0], grad(dark, rim, .4, 1.0), 'shell_root', seg=7)
    for i, (el, h) in enumerate(((84, .3), (62, .4), (40, .36), (18, .28))):
        p, n = at(180, el, .14)
        me.tube([p, p + n * h * .5 + Vector((0, .02, .05)), p + n * h + Vector((0, .08, .1))], [.12, .07, 0], grad(warm, '#fff0c9', .6, 1.3), 'shell_root', seg=7)


def web_fan(me, bone, s, base, size, spread, col, spine, rays=4, tilt=0):
    """Fin made of scalloped membrane plus spines."""
    bx, by, bz = base
    angs = [spread[0] + (spread[1] - spread[0]) * i / (rays - 1) for i in range(rays)]
    out = [(0, 0)]
    tips = []
    for i, a in enumerate(angs):
        r = size * (1 - .13 * abs(i - (rays - 1) * .45))
        t = (math.cos(math.radians(a)) * r, math.sin(math.radians(a)) * r)
        tips.append(t)
        out.append(t)
        if i < rays - 1:
            m_ = math.radians((a + angs[i + 1]) / 2)
            out.append((math.cos(m_) * size * .74, math.sin(m_) * size * .74))
    m = Matrix.Translation(Vector(base)) @ Matrix.Diagonal((s, 1, 1, 1)) @ Euler((math.radians(tilt), 0, math.radians(-18))).to_matrix().to_4x4()
    me.fan(out, .025, col, bone, m=m)
    for t in tips:
        me.tube([(0, 0, 0), (t[0] * .55, 0, t[1] * .55), (t[0] * 1.06, 0, t[1] * 1.06)], [.035, .026, .006], spine, bone, seg=5, m=m)


def crest(me, h, n, col, spine):
    pts = []
    for i in range(n):
        t = i / (n - 1)
        y = -.28 + .84 * t
        z = .3 + .66 * math.sqrt(max(0, 1 - (y / .6) ** 2)) - .04
        hh = h * math.sin(math.pi * (.16 + .74 * t)) ** .8
        pts.append((y, z, hh))
    # Membrane as quads between ridge line and scalloped top.
    vs, fs = [], []
    line = []
    for i in range(n):
        y, z, hh = pts[i]
        line.append((y, z, y + hh * .35, z + hh))
        if i < n - 1:
            y2, z2, h2 = pts[i + 1]
            line.append(((y + y2) / 2, (z + z2) / 2, (y + y2) / 2 + .2 * hh, (z + z2) / 2 + min(hh, h2) * .7))
    for x in (-.014, .014):
        for a, b, c, d in line:
            vs += [(x, a, b), (x * .3, c, d)]
    L = len(line)
    for k, flip in ((0, 0), (1, 1)):
        for i in range(L - 1):
            q = [k * 2 * L + 2 * i, k * 2 * L + 2 * i + 1, k * 2 * L + 2 * i + 3, k * 2 * L + 2 * i + 2]
            fs.append(q[::-1] if flip else q)
    for i in range(L - 1):
        a, b = 2 * i + 1, 2 * i + 3
        fs.append([a, a + 2 * L, b + 2 * L, b])
    me.add(vs, fs, col, 'crest_root', smooth=False)
    for y, z, hh in pts:
        me.tube([(0, y, z), (0, y + hh * .37, z + hh * 1.07)], [.028, .006], spine, 'crest_root', seg=5)


def amphibious(me, stage, pal=('#1857d6', '#54c8ff', '#2f8cff', '#ffe27a'), side=True, top_fin=True):
    lo, hi, mem, spine = pal
    g = grad(lo, hi, .2, .9)
    big, top = stage >= 2, stage == 3
    for s, b in ((1, 'fin_L'), (-1, 'fin_R')):
        if side: web_fan(me, b, s, (.52 * s, .06, .4), .9 if top else .68 if big else .42, (-22, 72) if big else (-8, 58), g, spine, 5 if big else 4)
        if top and side:
            web_fan(me, b, s, (.46 * s, .3, .3), .6, (-34, 30), g, spine, 4)
        # Webbed foot, splayed on the ground.
        f = Matrix.Translation(Vector((.34 * s, -.44, .035))) @ Euler((math.radians(-90), 0, math.radians(20 * s))).to_matrix().to_4x4()
        k = .36 if big else .28
        out = [(0, 0)]
        for i in range(3):
            a = math.radians(90 + (i - 1) * 34)
            out.append((math.cos(a) * k, math.sin(a) * k * 1.1))
            if i < 2:
                a += math.radians(17)
                out.append((math.cos(a) * k * .7, math.sin(a) * k * .75))
        me.fan([(x, -z) for x, z in out], .035, mem, 'body', m=f)
        if big:
            f2 = Matrix.Translation(Vector((.45 * s, .36, .035))) @ Euler((math.radians(-90), 0, math.radians(70 * s))).to_matrix().to_4x4()
            me.fan([(x * .8, -z * .8) for x, z in out], .035, mem, 'body', m=f2)
    if top_fin: crest(me, .66 if top else .46 if big else .17, 7 if top else 6 if big else 4, grad(lo, hi, .85, 1.35 if big else 1.1), spine)
    # Tail fin.
    if top:
        # Trailing whiskers and a lure, so the front reads as something from the deep.
        for s in (1, -1):
            p, n = at(50 * s, 12, 0)
            me.tube([p, p + n * .2 + Vector((0, -.08, .06)), p + n * .42 + Vector((0, -.02, .16))], [.035, .022, .006], spine, 'body', seg=6)
        p, n = at(0, 62, 0)
        me.tube([p, p + Vector((0, -.12, .26)), p + Vector((0, -.36, .3)), p + Vector((0, -.46, .16))], [.04, .028, .02, .016], hi, 'crest_root', seg=6)
        me.ball('#fff6a8', p + Vector((0, -.47, .12)), .075, bone='crest_root', seg=12, ring=8, mat='gloss')
    k = .66 if top else .5 if big else .3
    m = Matrix.Translation(Vector((0, .54, .3))) @ Euler((0, 0, math.radians(90))).to_matrix().to_4x4()
    me.fan([(0, 0), (k * .9, k * .75), (k * .62, k * .1), (k * .95, -k * .35)], .03, g, 'back_root', m=m)


def venomous(me, stage, pal=('#a24be0', '#5b1c96', '#d9ff4a'), back=True, legs=True):
    purple, deep, lime = pal
    big = stage >= 2
    # Raised zig-zag markings: visible as shape, not only as colour.
    for s in (1, -1):
        for az, el0, el1 in ((58, 34, 2), (88, 48, 4), (120, 44, 2)) if big else ((66, 34, 6), (100, 40, 6)):
            pts = [at((az + (6 if i % 2 else -6)) * s, el0 + (el1 - el0) * i / 4, .0)[0] for i in range(5)]
            me.tube(pts, [.012, .042, .05, .042, .012], purple, 'body', seg=6)
        # Fangs.
        L = .27 if big else .2
        p, n = at(13 * s, 3, .01)
        me.tube([p, p + Vector((.015 * s, -.05, -L * .45)), p + Vector((-.01 * s, -.02, -L))], [.055 if big else .04, .042 if big else .03, 0], grad('#d7c7ff', '#ffffff', .05, .35), 'jaw_root', seg=8, mat='gloss')
        # Angry brow spines.
        p, n = at(26 * s, 46, .0)
        k = 1.5 if big else 1
        me.tube([p, p + n * .1 * k + Vector((.03 * s, .03, .03)), p + n * .17 * k + Vector((.07 * s, .09, .07)) * k], [.05 * k, .032 * k, 0], grad(deep, purple, .75, 1.05), 'crest_root', seg=6)
    if stage == 3 and legs: spider_legs(me, pal)
    if not back:
        return
    if not big:
        for i in range(3):
            p, n = at(180, 66 - i * 24, -.01)
            me.tube([p, p + n * .1, p + n * .17 + Vector((0, .04, .01))], [.06, .035, 0], purple, 'back_root', seg=6)
        return
    for az, el, r in ((180, 62, .2), (142, 40, .165), (218, 40, .165), (180, 24, .17), (150, 74, .12), (210, 74, .12)):
        p, n = at(az, el, r * .55)
        me.ball(lambda q, c=p, rr=r: mix(rgb('#8f35dd'), rgb(lime), ((q - c).dot(n) / rr + .35)), p, (r, r, r * 1.12), bone='back_root', seg=12, ring=8, mat='gloss')
    for az, el in ((160, 10), (200, 10), (118, 24), (242, 24)):
        p, n = at(az, el, -.01)
        me.tube([p, p + n * .14, p + n * .27 + Vector((0, .04, .06))], [.06, .038, 0], grad(deep, purple, .3, .8), 'back_root', seg=6)


def spider_legs(me, pal):
    # Apex: arched spider legs and a crown of horns.
    purple, deep, lime = pal
    for s in (1, -1):
        for az, reach, lift in ((72, .56, .52), (104, .66, .6), (138, .6, .52)):
            p, n = at(az * s, 34, -.02)
            out = Vector((n.x, n.y, 0)).normalized()
            me.tube([p, p + out * reach * .5 + Vector((0, 0, lift)), p + out * reach + Vector((0, 0, lift * .55)), p + out * reach * 1.25 + Vector((0, 0, -p.z + .02))], [.06, .05, .036, 0], grad(purple, deep, .1, .9), 'back_root', seg=6)
        p, n = at(14 * s, 64, 0)
        me.tube([p, p + Vector((.02 * s, -.03, .16)), p + Vector((.07 * s, .06, .34))], [.055, .036, 0], grad(purple, lime, .95, 1.25), 'crest_root', seg=7)


def flame(me, p, d, h, w, bone, pal, lean=(0, .1, 0)):
    """One tongue of fire: hot at the root, dark at the tip."""
    dark, lava, hot = (rgb(c) for c in pal)
    p, d, L = Vector(p), Vector(d).normalized(), Vector(lean)
    def col(q):
        t = (q - p).length / h
        return mix(hot, lava, t * 2) if t < .5 else mix(lava, dark, (t - .5) * 2)
    me.tube([p - d * .04, p + d * h * .3 - L * h * .5, p + d * h * .68 + L * h * .5, p + d * h + L * h * 2.4], [w * .8, w, w * .55, 0], col, bone, seg=7, mat='gloss')


def ember(me, stage, pal=('#8a1210', '#ff5a14', '#ffe66a'), top=True, marks=True, plates=True):
    dark, lava, hot = pal
    rock = grad('#1f1216', '#5a3036', .1, .95)
    if marks:
        # Molten cracks: raised, so they read as shape as well as colour.
        for s in (1, -1):
            for az, e0, e1 in ((62, 30, 2), (92, 44, 4), (126, 36, 2)) if stage > 1 else ((68, 30, 4), (104, 34, 4)):
                me.tube([at((az + (7 if i % 2 else -7)) * s, e0 + (e1 - e0) * i / 4, 0)[0] for i in range(5)], [.01, .032, .042, .032, .01], hot if stage > 2 else lava, 'body', seg=5, mat='gloss')
    if stage > 1 and plates:
        for s in (1, -1):
            for a0, a1, e0, e1 in ((48, 80, -4, 22), (150, 178, 6, 34)):
                patch(me, *((a0, a1) if s > 0 else (-a1, -a0)), e0, e1, .02, .06, rock, lava, 'shell_root', 5, 4, .04)
    if top:
        # Mane of fire down the middle.
        row = {1: ((74, .2, .075), (100, .26, .085), (128, .18, .07)), 2: ((58, .24, .08), (76, .36, .1), (96, .44, .11), (118, .36, .1), (140, .24, .085)),
               3: ((52, .32, .1), (70, .5, .125), (90, .64, .14), (112, .54, .13), (134, .4, .11), (154, .28, .09))}[stage]
        for el, h, w in row:
            p, n = at(0 if el <= 90 else 180, el if el <= 90 else 180 - el, 0)
            flame(me, p, n + Vector((0, .25, .6)), h, w, 'crest_root', pal)
            if stage > 1:
                for s in (1, -1):
                    p2, n2 = at((38 if el <= 90 else 146) * s, min(62, (el if el <= 90 else 180 - el) * .85), 0)
                    flame(me, p2, n2 + Vector((0, .25, .7)), h * (.72 if stage > 2 else .5), w * .8, 'crest_root', pal)
    # Tail flame.
    p, n = at(180, 14, 0)
    for k in range(stage):
        flame(me, p + Vector((.1 * (k - (stage - 1) / 2), 0, .03 * k)), n + Vector((.45 * (k - (stage - 1) / 2), 0, .55)), .26 + .11 * stage, .08 + .015 * stage, 'back_root', pal)
    if stage > 1:
        # Swept horns.
        for s in (1, -1):
            p, n = at(32 * s, 48, 0)
            k = 1.45 if stage > 2 else 1
            me.tube([p, p + Vector((.12 * s, .02, .12)) * k, p + Vector((.2 * s, .12, .24)) * k, p + Vector((.17 * s, .26, .4)) * k], [.075 * k, .06 * k, .038 * k, 0], grad('#24161a', hot, .8, 1.35), 'crest_root', seg=7)
    if stage > 2:
        # Shoulder vents, each breathing its own flame.
        for s in (1, -1):
            for az, el in ((78, 30), (128, 30)):
                p, n = at(az * s, el, -.02)
                me.tube([p, p + n * .16 + Vector((0, 0, .06)), p + n * .24 + Vector((0, 0, .12))], [.15, .1, .085], rock, 'back_root', seg=8)
                flame(me, p + n * .22 + Vector((0, 0, .11)), n * .5 + Vector((0, .1, 1)), .36, .085, 'back_root', pal)


def feather(L, w, a):
    c, s = math.cos(a), math.sin(a)
    return [(x * c - z * s, x * s + z * c) for x, z in ((0, 0), (L * .35, w), (L * .8, w * .85), (L, w * .1), (L * .8, -w * .5), (L * .35, -w * .6))]


def winged(me, stage, pal=('#efe6ff', '#6f5fd0', '#ffb01a'), plumes=True, tail=True):
    pale, shade, tip = (rgb(c) for c in pal)
    n, L = {1: (4, .5), 2: (6, .86), 3: (8, 1.2)}[stage]
    for s, bone in ((1, 'fin_L'), (-1, 'fin_R')):
        root = Vector((.4 * s, .16, .56))
        for row in range(1 if stage == 1 else 2):
            m = Matrix.Translation(root + Vector((0, -.05 * row, .02 * row))) @ Matrix.Diagonal((s, 1, 1, 1)) @ Euler((math.radians(-42), 0, math.radians(16))).to_matrix().to_4x4()
            k = L * (1 if row == 0 else .58)
            def col(q, k=k, row=row):
                t = (q - root).length / k
                return mix(tip, pale, min(1, abs(t - 1) * 5)) if t > .8 else mix(shade, pale, t * 1.1 + .2 * row)
            for i in range(n):
                u = i / (n - 1)
                a = math.radians(-20 + 98 * u)
                me.fan(feather(k * (.62 + .38 * math.sin(math.pi * (.2 + .62 * u))), .085 + .03 * stage, a), .02, col, bone, m=m)
            if row == 0:
                me.tube([(0, 0, 0), (k * .22, 0, k * .3), (k * .2, 0, k * .62)], [.085, .06, .02], pal[0], bone, seg=6, m=m)
    if plumes:
        for s in (1, -1):
            for i in range(1 if stage < 3 else 2):
                p, _ = at((14 + 20 * i) * s, 62, 0)
                k = {1: .24, 2: .34, 3: .46}[stage] * (1 - .25 * i)
                me.tube([p, p + Vector((.05 * s, -.06, .7)) * k, p + Vector((.35 * s, .25, 1.15)) * k, p + Vector((.62 * s, .75, 1.1)) * k], [.028, .024, .02, .014], pal[1], 'crest_root', seg=5)
                me.ball(pal[2], p + Vector((.62 * s, .75, 1.1)) * k, .05 + .012 * stage, bone='crest_root', seg=8, ring=6, mat='gloss')
    if tail:
        k = .28 + .17 * stage
        m = Matrix.Translation(Vector((0, .5, .3))) @ Euler((math.radians(-62), 0, 0)).to_matrix().to_4x4()
        for i in range(3 if stage < 3 else 5):
            a = math.radians(90 + (i - (1 if stage < 3 else 2)) * 24)
            me.fan(feather(k, .1, a), .02, lambda q: mix(pale, tip, ((q - Vector((0, .5, .3))).length / k - .6) * 3), 'back_root', m=m)


def clips(rig, form):
    F = ('fin_L', 'fin_R')
    def fins(d):
        return {F[0]: {f: {'r': (0, -a, 0)} for f, a in d.items()}, F[1]: {f: {'r': (0, a, 0)} for f, a in d.items()}}
    blink = {0: {}, 34: {}, 37: {'s': (1, 1, .1)}, 40: {}, 60: {}}
    clip(rig, 'idle', {
        'body': {0: {}, 15: {'s': (1.04, 1.04, .94)}, 30: {}, 45: {'s': (.97, .97, 1.05)}, 60: {}},
        'eyes': blink, 'back_root': {0: {}, 30: {'s': 1.05}, 60: {}}, 'crest_root': {0: {}, 30: {'r': (-4, 0, 0)}, 60: {}},
        **fins({0: 0, 30: 12, 60: 0})})
    clip(rig, 'move', {
        'body': {0: {'s': (1.12, 1.12, .82)}, 5: {'s': (.9, .94, 1.14), 'l': (0, 0, .12), 'r': (8, 0, 0)}, 9: {'s': (.96, .98, 1.05), 'l': (0, 0, .16)}, 14: {'s': (1.02, 1.05, .96), 'l': (0, 0, .03), 'r': (-5, 0, 0)}, 16: {'s': (1.12, 1.12, .82)}},
        'shell_root': {0: {'l': (0, 0, -.02)}, 8: {'l': (0, 0, .035)}, 16: {'l': (0, 0, -.02)}},
        'back_root': {0: {'s': (1.05, 1.05, .92)}, 8: {'s': (.96, .96, 1.08)}, 16: {'s': (1.05, 1.05, .92)}},
        'crest_root': {0: {'r': (6, 0, 0)}, 8: {'r': (-10, 0, 0)}, 16: {'r': (6, 0, 0)}},
        **fins({0: 22, 8: -18, 16: 22})})
    # maw poses: the rest ball is 5 cm, so scale 5 is a 25 cm radius mouth.
    M = lambda w, h, y=-.17, z=.05: {'s': (w, 1.8, h), 'l': (0, y, z)}
    HID = {'s': .02, 'l': (0, .12, 0)}
    clip(rig, 'attack', {
        'body': {0: {}, 2: {'s': (1.12, .84, 1.12), 'l': (0, .1, .04), 'r': (-16, 0, 0)}, 5: {'s': (1.06, 1.3, 1.02), 'l': (0, -.3, .1), 'r': (-14, 0, 0)}, 8: {'s': (1.2, 1.02, .8), 'l': (0, -.16, 0), 'r': (8, 0, 0)}, 11: {'s': (.95, 1, 1.07)}, 14: {}},
        'maw': {0: {}, 1: M(5.6, 5.2), 4: M(7.2, 6.4), 6: M(7, 6), 8: M(5, .8), 10: {}, 14: {}},
        'smile': {0: {}, 1: HID, 8: HID, 10: {}, 14: {}},
        'eyes': {0: {}, 5: {'s': (1.1, 1, .5)}, 8: {'s': (1.1, 1, .3)}, 12: {}, 14: {}},
        'jaw_root': {0: {}, 2: {'l': (0, -.1, .1), 's': (1.3, 1.1, 1.2)}, 6: {'l': (0, -.08, -.02), 's': (1.35, 1.1, 1.3)}, 14: {}}})
    # Looping inhale: swollen, leaning in, mouth wide and fluttering.
    puff = lambda k: {'s': (1.14 + k, 1.06, 1.14 - k), 'l': (0, .02, .02), 'r': (-7, 0, 0)}
    clip(rig, 'inhale', {
        'body': {0: puff(0), 3: puff(.05), 6: puff(0), 9: puff(-.03), 12: puff(0)},
        'maw': {0: M(7, 6.4), 3: M(7.7, 5.9), 6: M(7, 6.4), 9: M(6.6, 6.9), 12: M(7, 6.4)},
        'smile': {0: HID, 12: HID},
        'eyes': {0: {'s': (1.08, 1, .62), 'l': (0, 0, .06)}, 12: {'s': (1.08, 1, .62), 'l': (0, 0, .06)}},
        'jaw_root': {0: {'l': (0, -.12, .13), 's': (1.4, 1.1, 1.1)}, 12: {'l': (0, -.12, .13), 's': (1.4, 1.1, 1.1)}},
        **fins({0: -20, 3: -34, 6: -20, 9: -30, 12: -20}), 'crest_root': {0: {'r': (12, 0, 0)}, 6: {'r': (16, 0, 0)}, 12: {'r': (12, 0, 0)}}})
    clip(rig, 'hurt', {
        'body': {0: {}, 2: {'s': (1.2, 1.1, .74), 'l': (0, .1, 0), 'r': (-14, 0, 0)}, 6: {'s': (.92, .92, 1.1), 'r': (5, 0, 0)}, 10: {}},
        'eyes': {0: {}, 2: {'s': (1.1, 1, .3)}, 8: {'s': (1.1, 1, .3)}, 10: {}}})
    clip(rig, 'consume', {
        'body': {0: puff(0), 3: {'s': (1.36, 1.3, .82)}, 7: {'s': (1.42, 1.36, .72)}, 11: {'s': (.84, .84, 1.24), 'l': (0, 0, .12)}, 15: {'s': (1.12, 1.12, .88)}, 19: {'s': (.97, .97, 1.04)}, 22: {}},
        'maw': {0: M(6, 5.4), 2: M(4, .7), 5: {}, 22: {}},
        'smile': {0: HID, 3: HID, 5: {'s': (.6, 1, 1)}, 13: {'s': (1.3, 1, 1.3)}, 22: {}},
        'eyes': {0: {}, 3: {'s': (1.15, 1, .18)}, 10: {'s': (1.15, 1, .18)}, 13: {'s': (1.05, 1, 1.12)}, 22: {}}})
    clip(rig, 'evolve', {
        'body': {0: {}, 8: {'s': (1.25, 1.25, .6)}, 16: {'s': (.7, .7, 1.4), 'l': (0, 0, .5), 'r': (0, 0, 180)}, 24: {'s': (.9, .9, 1.15), 'l': (0, 0, .4), 'r': (0, 0, 360)}, 30: {'s': (1.25, 1.25, .72), 'r': (0, 0, 360)}, 36: {'s': (.95, .95, 1.08), 'r': (0, 0, 360)}, 42: {'r': (0, 0, 360)}}})
    clip(rig, 'death', {
        'body': {0: {}, 6: {'s': (.9, .9, 1.14)}, 16: {'s': (1.4, 1.4, .34)}, 24: {'s': (1.55, 1.55, .2)}, 40: {'s': (1.6, 1.6, .16)}},
        'eyes': {0: {}, 10: {'s': (1.2, 1, .2)}, 40: {'s': (1.2, 1, .2)}}})
    if 'armored' in parts(form):
        clip(rig, 'charge', {'body': {0: {}, 3: {'s': (1.15, .8, .95), 'l': (0, .12, 0)}, 6: {'s': (.86, 1.3, .86), 'l': (0, -.1, .02), 'r': (18, 0, 0)}, 12: {'s': (.88, 1.26, .88), 'l': (0, -.1, .06), 'r': (15, 0, 0)}, 18: {}},
                             'eyes': {0: {}, 4: {'s': (1.1, 1, .45)}, 14: {'s': (1.1, 1, .45)}, 18: {}}})
    if 'amphibious' in parts(form):
        clip(rig, 'leap', {'body': {0: {'s': (1.15, 1.15, .7)}, 4: {'s': (.82, .9, 1.3), 'r': (-16, 0, 0)}, 10: {'s': (1, 1.05, 1)}, 15: {'s': (.9, 1, 1.12), 'r': (14, 0, 0)}, 17: {'s': (1.28, 1.28, .62)}, 22: {}},
                           **fins({0: 30, 5: -45, 10: 10, 15: -30, 22: 0}), 'crest_root': {0: {}, 6: {'r': (-20, 0, 0)}, 22: {}}})
    if 'ember' in parts(form):
        roar = {'s': (.95, 1.18, 1.0), 'l': (0, -.08, .03), 'r': (6, 0, 0)}
        clip(rig, 'flame', {'body': {0: {}, 3: {'s': (1.2, .9, 1.12), 'l': (0, .08, .03), 'r': (-16, 0, 0)}, 6: roar, 9: {**roar, 'r': (6, 0, 7)}, 12: {**roar, 'r': (6, 0, -7)}, 16: roar, 21: {}},
                            'maw': {0: {}, 3: M(4, 4), 5: M(6.4, 5.4), 16: M(6.4, 5.4), 19: {}, 21: {}}, 'smile': {0: {}, 2: HID, 17: HID, 19: {}, 21: {}},
                            'eyes': {0: {}, 5: {'s': (1.1, 1, .5)}, 16: {'s': (1.1, 1, .5)}, 21: {}}, 'crest_root': {0: {}, 6: {'s': 1.25}, 16: {'s': 1.2}, 21: {}}, 'back_root': {0: {}, 6: {'s': 1.2}, 21: {}}})
    if 'winged' in parts(form):
        clip(rig, 'gust', {'body': {0: {}, 4: {'s': (.92, .92, 1.14), 'l': (0, .08, .12), 'r': (-14, 0, 0)}, 8: {'s': (1.14, 1.1, .86), 'l': (0, -.1, .04), 'r': (12, 0, 0)}, 16: {}},
                           **fins({0: 0, 4: 62, 8: -58, 12: 14, 16: 0}), 'crest_root': {0: {}, 4: {'r': (-14, 0, 0)}, 8: {'r': (18, 0, 0)}, 16: {}}})
    if 'venomous' in parts(form):
        clip(rig, 'venom', {'body': {0: {}, 5: {'s': (1.12, .9, 1.06), 'l': (0, .08, 0), 'r': (-18, 0, 0)}, 8: {'s': (.9, 1.22, .92), 'l': (0, -.16, 0), 'r': (14, 0, 0)}, 14: {}},
                            'jaw_root': {0: {}, 5: {'r': (-24, 0, 0)}, 8: {'s': (1.5, 1.1, 2)}, 14: {}},
                            'back_root': {0: {}, 5: {'s': 1.22}, 8: {'s': .86}, 14: {}}})


def build(form):
    reset()
    rig = make_rig('player_rig', BONES)
    me = Mesh()
    core(me, form)
    top = apex(form)
    A = lambda st, pal: armored(me, st, pal)
    F = lambda st, pal, **k: amphibious(me, st, pal, **k)
    if base(form) == 'tideshell':
        A(2 if top else 1, ('#1fa6b8', '#0d5f7c', '#ffe9a8'))
        F(3 if top else 2, ('#0f7fb0', '#7af0e0', '#23b6c8', '#ffe27a'))
    elif base(form) == 'mirefang':
        F(3 if top else 2, ('#5a2ab0', '#7fe8d8', '#7a4be0', '#d9ff4a'))
        venomous(me, 2 if top else 1)
    elif base(form) == 'thornshell':
        A(3 if top else 2, ('#8a3fd0', '#46187a', '#d9ff4a'))
        venomous(me, 3 if top else 2, back=False)
    elif base(form) == 'magmashell':
        A(3 if top else 1, ('#5a3036', '#241318', '#ff8a2a'))
        ember(me, 3 if top else 2, top=False, plates=False)
    elif base(form) == 'galehorn':
        A(3 if top else 1, ('#e8c070', '#9a6a2a', '#fff6d8'))
        winged(me, 3 if top else 2, ('#fff6dc', '#e0a85a', '#ff9a2a'), plumes=False)
    elif base(form) == 'steamfin':
        F(3 if top else 2, ('#c03a2a', '#ffb27a', '#e0603a', '#fff0b0'))
        ember(me, 3 if top else 1, top=False, plates=False)
    elif base(form) == 'skyfin':
        F(3 if top else 1, ('#1f6fe0', '#a8ecff', '#4aa8ff', '#ffffff'), side=False)
        winged(me, 3 if top else 2, ('#e8fbff', '#6ab4ff', '#2f6fe0'), plumes=not top, tail=False)
    elif base(form) == 'hexflame':
        venomous(me, 3 if top else 1, ('#ff4ab0', '#5a1050', '#ffd0f0'), back=False)
        ember(me, 3 if top else 2, ('#3a0a5a', '#c02ae0', '#ffb0f0'), marks=False, plates=top)
    elif base(form) == 'duskwing':
        venomous(me, 2 if top else 1, ('#8a6aff', '#2a1a6a', '#7affd0'))
        winged(me, 3 if top else 2, ('#8f7af0', '#251a5a', '#7affd0'), plumes=top)
    elif base(form) == 'cinderwing':
        ember(me, 3 if top else 1, plates=False)
        winged(me, 3 if top else 2, ('#ffb02a', '#c0200f', '#fff29a'), plumes=False)
    elif form != 'slime':
        {'armored': armored, 'amphibious': amphibious, 'venomous': venomous, 'ember': ember, 'winged': winged}[base(form)](me, int(form[-1]))
    me.object('player_' + form, rig)
    clips(rig, form)
    save('player_' + form)
    export(form)
    preview(os.path.join(PREVIEWS, form + '.webp'), 320, (0, 0, .66 if top else .55), (6.4 if 'winged' in parts(form) else 5.4) if top else (5.2 if 'winged' in parts(form) else 4.4) if form in PARTS or form == 'winged2' else 3.8)
    shots = os.environ.get('EVOX_SHOTS')
    if shots:
        preview(os.path.join(shots, form + '_game.png'), 160, (0, 0, .4), 14, 0, 52, bg=1, fov=10)
        for az in (0, 90, 180):
            preview(os.path.join(shots, f'{form}_{az}.png'), 220, (0, 0, .55), 3.8, az, 12)
        for act, fr in (('attack', 3), ('inhale', 3), ('consume', 6)):
            a = bpy.data.actions[act]
            rig.animation_data.action = a
            rig.animation_data.action_slot = a.slots[0]
            bpy.context.scene.frame_set(fr)
            preview(os.path.join(shots, f'{form}_{act}.png'), 300, (0, 0, .55), 3.8, 30, 22)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for f in args or FORMS:
        build(f)
