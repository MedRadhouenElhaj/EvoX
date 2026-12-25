"""Beetle, frog, spider, mantis, salamander, moth, scorpion, hornet, bramble boar.

Usage: blender -b --factory-startup --python wildlife.py -- [species ...]
"""
import sys, os
sys.path.insert(0, os.path.dirname(__file__))
from common import *

V = Vector


def eye(me, p, r, bone, col='#0c1016', glint=True, look=(0, -1, .35)):
    me.ball(col, p, r, bone=bone, seg=10, ring=8, mat='gloss')
    if glint:
        me.ball('#ffffff', V(p) + V(look).normalized() * r * .82 + V((r * .25, 0, r * .2)), r * .3, bone=bone, seg=6, ring=5, mat='gloss')


def legs(rows, side_x):
    """rows: {name: (hip, knee, foot)} for the left side; returns both sides."""
    out = {}
    for n, pts in rows.items():
        for s, tag in ((1, 'L'), (-1, 'R')):
            out[n + tag] = [V((p[0] * s, p[1], p[2])) for p in pts]
    return out


def leg_mesh(me, L, r, col, tip=None):
    for n, (h, k, f) in L.items():
        me.tube([h, k, f], [r, r * .8, r * .3], col, n, seg=6)
        me.ball(col, k, r * 1.05, bone=n, seg=6, ring=5)


def leg_bones(L, parent='root'):
    return {n: (parent, tuple(p[0])) for n, p in L.items()}


def gait(L, length, swing, lift, groups):
    """Alternating leg swing. groups maps a leg name to phase 0 or 1."""
    keys = {}
    for n in L:
        s = 1 if n.endswith('L') else -1
        ph = groups(n)
        a, h = swing * (1 if ph else -1) * s, length // 2
        up = -lift * s
        keys[n] = {0: {'r': (0, 0, a)}, h // 2: {'r': (0, up if ph else 0, 0)}, h: {'r': (0, 0, -a)}, h + h // 2: {'r': (0, 0 if ph else up, 0)}, length: {'r': (0, 0, a)}}
    return keys


def beetle():
    L = legs({'leg_a': ((.2, -.18, .22), (.42, -.3, .28), (.5, -.42, 0)), 'leg_b': ((.24, .02, .22), (.48, .02, .3), (.6, .04, 0)), 'leg_c': ((.2, .2, .22), (.42, .32, .28), (.5, .48, 0))}, 1)
    rig = make_rig('beetle_rig', {'root': (None, (0, 0, 0)), 'body': ('root', (0, 0, .25)), 'head': ('body', (0, -.32, .26)), 'wing_L': ('body', (.04, -.2, .5)), 'wing_R': ('body', (-.04, -.2, .5)), **leg_bones(L)})
    me = Mesh()
    leg_mesh(me, L, .04, '#4a2410')
    me.ball(grad('#5a2a10', '#8a4418', .1, .4), (0, .06, .27), (.3, .42, .17), bone='body', seg=14, ring=8)
    spots = [V((.17, .0, .5)), V((.2, .25, .45)), V((.09, .16, .56))]
    for s, b in ((1, 'wing_L'), (-1, 'wing_R')):
        def half(p, s=s):
            p.x = max(p.x * s, .015) * s
            return p
        def col(p, s=s):
            q = V((abs(p.x), p.y, p.z))
            if any((q - c).length < .085 for c in spots):
                return rgb('#ffe08a')
            return mix(rgb('#b32a12'), rgb('#ff7a2b'), (p.z - .25) / .32)
        me.ball(col, (0, .1, .28), (.36, .45, .3), bone=b, seg=22, ring=14, mat='gloss', deform=half)
    me.ball(grad('#5a2a10', '#c9702c', .2, .45), (0, -.29, .3), (.26, .16, .17), bone='body', seg=12, ring=8)
    me.ball(grad('#5a2a10', '#8a4418', .15, .4), (0, -.45, .26), (.17, .14, .13), bone='head', seg=12, ring=8)
    me.tube([(0, -.54, .3), (0, -.7, .4), (0, -.74, .58)], [.05, .035, 0], grad('#8a4418', '#ffe0a0', .3, .56), 'head', seg=7)
    for s in (1, -1):
        eye(me, (.12 * s, -.52, .32), .055, 'head')
        me.tube([(.06 * s, -.56, .32), (.16 * s, -.72, .42), (.26 * s, -.76, .4)], [.012, .01, .02], '#4a2410', 'head', seg=5)
    me.object('beetle', rig)
    tri = lambda n: (n[4] in 'ac') == n.endswith('L')
    clip(rig, 'idle', {'body': {0: {}, 30: {'l': (0, 0, .015)}, 60: {}}, 'head': {0: {}, 15: {'r': (0, 0, 10)}, 40: {'r': (0, 0, -10)}, 60: {}}})
    clip(rig, 'move', {**gait(L, 12, 22, 16, tri), 'body': {0: {'r': (0, 3, 0)}, 6: {'r': (0, -3, 0), 'l': (0, 0, .02)}, 12: {'r': (0, 3, 0)}}})
    clip(rig, 'hurt', {'body': {0: {}, 3: {'r': (-16, 0, 0), 'l': (0, .06, .08)}, 9: {}}, 'wing_L': {0: {}, 3: {'r': (0, 0, 24)}, 9: {}}, 'wing_R': {0: {}, 3: {'r': (0, 0, -24)}, 9: {}}})
    clip(rig, 'death', {'root': {0: {}, 6: {'r': (0, 90, 0), 'l': (0, 0, .5)}, 13: {'r': (0, 180, 0), 'l': (0, 0, .56)}, 18: {'r': (0, 172, 0), 'l': (0, 0, .56)}, 24: {'r': (0, 180, 0), 'l': (0, 0, .56)}},
                        **{n: {0: {}, 13: {}, 22: {'r': (0, -30 if n.endswith('L') else 30, 0)}} for n in L}})


def frog():
    rig = make_rig('frog_rig', {'root': (None, (0, 0, 0)), 'body': ('root', (0, .15, .2)), 'throat': ('body', (0, -.28, .22)), 'eyes': ('body', (0, -.2, .5)),
                                'arm_L': ('body', (.24, -.18, .24)), 'arm_R': ('body', (-.24, -.18, .24)), 'thigh_L': ('body', (.24, .24, .24)), 'thigh_R': ('body', (-.24, .24, .24))})
    me = Mesh()
    def skin(p):
        if p.z < .2:
            return mix(rgb('#ffe9a3'), rgb('#59c23a'), (p.z - .13) / .09)
        stripe = abs(abs(p.x) - .14) < .035 and p.y > -.25
        return rgb('#e9f25a') if stripe else mix(rgb('#3aa52e'), rgb('#8be04a'), (p.z - .2) / .3)
    def shape(p):
        p.z *= 1 - .25 * max(0, p.y)
        p.x *= 1 - .12 * max(0, -p.y) ** 2
        return p
    me.ball(skin, (0, .02, .28), (.34, .46, .22), rot=(14, 0, 0), bone='body', seg=26, ring=16, deform=shape)
    me.ball('#ffe9a3', (0, -.27, .2), (.22, .16, .1), bone='throat', seg=10, ring=7)
    pts = [(.27 * math.sin(a), -.02 - .4 * math.cos(a), .315 + .02 * abs(math.sin(a))) for a in [math.radians(x) for x in range(-60, 61, 15)]]
    me.tube(pts, .012, '#1f5a1e', 'body', seg=5)
    for s, t in ((1, 'L'), (-1, 'R')):
        me.ball('#6fd040', (.18 * s, -.2, .47), .115, bone='eyes', seg=10, ring=8)
        me.ball('#ffd23d', (.2 * s, -.25, .5), .09, bone='eyes', seg=10, ring=8, mat='gloss')
        me.ball('#0c1016', (.215 * s, -.315, .51), (.05, .035, .035), bone='eyes', seg=8, ring=6, mat='gloss')
        me.tube([(.22 * s, -.18, .24), (.36 * s, -.22, .16), (.32 * s, -.32, .03)], [.075, .055, .045], '#4bb234', 'arm_' + t, seg=7)
        me.tube([(.2 * s, .2, .24), (.42 * s, .08, .3), (.5 * s, .02, .24)], [.13, .13, .07], '#4bb234', 'thigh_' + t, seg=8)
        me.tube([(.5 * s, .02, .24), (.44 * s, .34, .12), (.4 * s, .38, .04)], [.075, .055, .045], '#3aa52e', 'thigh_' + t, seg=7)
        for (x, y), b, k in (((.32, -.32), 'arm_', .13), ((.4, .36), 'thigh_', .22)):
            for a in (-32, 0, 32):
                r = math.radians(a + 14 * s)
                tip = (x * s + math.sin(r) * k, y - math.cos(r) * k, .025)
                me.tube([(x * s, y, .035), tip], [.035, .02], '#ff9a3d', b + t, seg=5)
                me.ball('#ff9a3d', tip, .032, bone=b + t, seg=6, ring=4)
    me.object('frog', rig)
    clip(rig, 'idle', {'throat': {0: {}, 8: {'s': 1.25}, 16: {}, 24: {'s': 1.25}, 32: {}, 60: {}}, 'eyes': {0: {}, 44: {}, 47: {'s': (1, 1, .3)}, 50: {}, 60: {}}, 'body': {0: {}, 30: {'s': (1.02, 1, 1.04)}, 60: {}}})
    def hop(n, h):
        q = lambda x: round(x * n)
        T = {'thigh_L': 1, 'thigh_R': -1}
        return {'body': {0: {'l': (0, 0, -.05), 'r': (4, 0, 0)}, q(.3): {'l': (0, 0, h), 'r': (-22, 0, 0)}, q(.7): {'l': (0, 0, h), 'r': (12, 0, 0)}, n: {'l': (0, 0, -.05), 'r': (4, 0, 0)}},
                **{b: {0: {}, q(.25): {'r': (62, 0, -18 * s), 's': (1, 1.2, 1)}, q(.6): {'r': (50, 0, -10 * s)}, n: {}} for b, s in T.items()},
                **{b: {0: {}, q(.3): {'r': (45, 0, 0)}, q(.7): {'r': (-40, 0, 0)}, n: {}} for b in ('arm_L', 'arm_R')}}
    clip(rig, 'move', hop(16, .1))
    clip(rig, 'hop', hop(15, .22))
    clip(rig, 'hurt', {'body': {0: {}, 3: {'s': (1.15, .9, .7), 'r': (-14, 0, 0)}, 9: {}}, 'eyes': {0: {}, 3: {'s': (1, 1, .3)}, 9: {}}})
    clip(rig, 'death', {'root': {0: {}, 8: {'r': (0, 100, 0), 'l': (0, 0, .4)}, 15: {'r': (0, 180, 0), 'l': (0, 0, .5)}, 24: {'r': (0, 180, 0), 'l': (0, 0, .5)}},
                        'thigh_L': {0: {}, 15: {}, 24: {'r': (30, 0, 20)}}, 'thigh_R': {0: {}, 15: {}, 24: {'r': (30, 0, -20)}}})


def spider():
    L = {}
    rows = {'leg_a': (-60, .72), 'leg_b': (-22, .74), 'leg_c': (16, .74), 'leg_d': (54, .8)}
    base = {}
    for n, (a, r) in rows.items():
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        base[n] = ((.16 * c, -.12 + .16 * s, .34), (.46 * c, -.12 + .5 * s, .66), (r * c, -.12 + r * s, 0))
    L = legs(base, 1)
    rig = make_rig('spider_rig', {'root': (None, (0, 0, 0)), 'body': ('root', (0, -.1, .34)), 'abdomen': ('body', (0, .1, .38)), 'fang_L': ('body', (.07, -.38, .3)), 'fang_R': ('body', (-.07, -.38, .3)), **leg_bones(L, 'body')})
    me = Mesh()
    band = lambda p: rgb('#ff5fb0') if .3 < math.hypot(p.x, p.y + .12) < .42 else rgb('#3c1650')
    leg_mesh(me, L, .042, band)
    me.ball(grad('#2a0f3a', '#6a2a8c', .2, .5), (0, -.16, .36), (.23, .25, .18), bone='body', seg=14, ring=10)
    marks = [V((0, .28, .78)), V((.13, .44, .7)), V((-.13, .44, .7)), V((0, .56, .62))]
    ab = lambda p: rgb('#ff5fb0') if any((p - c).length < .095 for c in marks) else mix(rgb('#2a0f3a'), rgb('#8a35b0'), (p.z - .25) / .5)
    me.ball(ab, (0, .38, .48), (.33, .38, .3), bone='abdomen', seg=24, ring=16)
    for i in range(3):
        for s in ((0,) if i == 0 else (1, -1)):
            y = .2 + i * .16
            me.tube([(.18 * s, y, .7 + (.06 if s == 0 else 0)), (.24 * s, y + .06, .9 - i * .05)], [.045, 0], '#ff9ad0', 'abdomen', seg=5)
    for s, t in ((1, 'L'), (-1, 'R')):
        for x, z, r in ((.07, .44, .055), (.15, .4, .04), (.04, .36, .032), (.13, .48, .03)):
            me.ball('#ffe14a', (x * s, -.375 + .1 * x, z), r, bone='body', seg=8, ring=6, mat='gloss')
        me.tube([(.07 * s, -.36, .3), (.1 * s, -.48, .24), (.05 * s, -.5, .1)], [.05, .035, 0], '#ffd7ef', 'fang_' + t, seg=6)
    me.object('spider', rig)
    alt = lambda n: ((ord(n[4]) - 97) % 2 == 0) == n.endswith('L')
    clip(rig, 'idle', {'abdomen': {0: {}, 30: {'s': 1.04, 'r': (3, 0, 0)}, 60: {}}, 'body': {0: {}, 30: {'l': (0, 0, -.02)}, 60: {}}, 'leg_aL': {0: {}, 40: {}, 46: {'r': (18, 0, 0)}, 52: {}, 60: {}}})
    clip(rig, 'move', {**gait(L, 12, 18, 14, alt), 'abdomen': {0: {'r': (0, 0, 5)}, 6: {'r': (0, 0, -5)}, 12: {'r': (0, 0, 5)}}})
    rear = {n: {0: {}, 7: {'r': (52, 0, 0), 'l': (0, 0, .1)}, 11: {'r': (-14, 0, 0)}, 18: {}} for n in ('leg_aL', 'leg_aR')}
    clip(rig, 'attack', {'body': {0: {}, 7: {'r': (-22, 0, 0), 'l': (0, .1, .06)}, 11: {'r': (16, 0, 0), 'l': (0, -.26, 0)}, 18: {}}, **rear, 'fang_L': {0: {}, 7: {'r': (-30, 0, 12)}, 11: {'r': (18, 0, 0)}, 18: {}}, 'fang_R': {0: {}, 7: {'r': (-30, 0, -12)}, 11: {'r': (18, 0, 0)}, 18: {}}})
    clip(rig, 'hurt', {'body': {0: {}, 3: {'l': (0, .1, -.1), 'r': (-12, 0, 0)}, 9: {}}})
    clip(rig, 'death', {'root': {0: {}, 7: {'r': (0, 95, 0), 'l': (0, 0, .5)}, 14: {'r': (0, 180, 0), 'l': (0, 0, .8)}, 24: {'r': (0, 180, 0), 'l': (0, 0, .78)}},
                        **{n: {0: {}, 14: {}, 24: {'r': (0, (34 if n.endswith('L') else -34), 0)}} for n in L}})


def mantis():
    L = legs({'leg_b': ((.12, .05, .75), (.62, -.12, .95), (.78, -.3, 0)), 'leg_c': ((.12, .3, .72), (.6, .5, .95), (.78, .8, 0))}, 1)
    rig = make_rig('mantis_rig', {'root': (None, (0, 0, 0)), 'body': ('root', (0, .15, .75)), 'thorax': ('body', (0, -.05, .82)), 'head': ('thorax', (0, -.42, 1.62)),
                                  'arm_L': ('thorax', (.14, -.36, 1.4)), 'arm_R': ('thorax', (-.14, -.36, 1.4)), 'blade_L': ('arm_L', (.34, -.72, 1.12)), 'blade_R': ('arm_R', (-.34, -.72, 1.12)),
                                  'wing_L': ('body', (.05, .05, .92)), 'wing_R': ('body', (-.05, .05, .92)), **leg_bones(L)})
    me = Mesh()
    leg_mesh(me, L, .05, grad('#1f5c2a', '#63b83a', 0, .95))
    me.tube([(0, -.1, .8), (0, .2, .78), (0, .7, .72), (0, 1.15, .82)], [.12, .2, .22, .03], grad('#c8e06a', '#5aa838', .6, .95), 'body', seg=12)
    me.tube([(0, .05, .8), (0, -.18, 1.08), (0, -.38, 1.48), (0, -.43, 1.62)], [.15, .11, .12, .07], grad('#4a9c34', '#a8dc4a', .8, 1.6), 'thorax', seg=10)
    for s, t in ((1, 'L'), (-1, 'R')):
        w = [(0, 0), (.16, .12), (.2, .55), (.1, 1.12), (0, 1.2), (-.03, .5)]
        m = Matrix.Translation(V((.05 * s, .02, .97))) @ Matrix.Diagonal((s, 1, 1, 1)) @ Euler((math.radians(-86), 0, math.radians(-7))).to_matrix().to_4x4()
        me.fan(w, .03, lambda p: mix(rgb('#2f8f3a'), rgb('#ffb03a'), (p.y - .35) / .9), 'wing_' + t, m=m)
        # Raptorial arms with serrated scythes.
        me.tube([(.13 * s, -.36, 1.42), (.3 * s, -.5, 1.24), (.34 * s, -.72, 1.12)], [.07, .075, .05], '#63b83a', 'arm_' + t, seg=8)
        me.tube([(.34 * s, -.72, 1.12), (.33 * s, -.86, 1.42), (.3 * s, -1.0, 1.66)], [.055, .1, .07], grad('#63b83a', '#d8462e', 1.1, 1.6), 'blade_' + t, seg=8, flat=.55)
        me.tube([(.3 * s, -.98, 1.68), (.27 * s, -1.2, 1.5), (.24 * s, -1.24, 1.06)], [.075, .06, 0], grad('#ffe9c4', '#d8462e', 1.1, 1.7), 'blade_' + t, seg=7, flat=.5)
        for i in range(3):
            y, z = -.86 - .04 * i, 1.3 + .12 * i
            me.tube([(.33 * s, y, z), (.32 * s, y - .13, z - .02)], [.028, 0], '#ffe9c4', 'blade_' + t, seg=5)
        me.ball('#ffcf3a', (.17 * s, -.5, 1.76), (.09, .1, .12), bone='head', seg=12, ring=8, mat='gloss')
        me.ball('#201010', (.2 * s, -.585, 1.77), (.035, .03, .045), bone='head', seg=8, ring=6, mat='gloss')
        me.tube([(.06 * s, -.52, 1.84), (.14 * s, -.7, 2.1), (.26 * s, -.95, 2.16)], [.018, .012, .006], '#d8462e', 'head', seg=5)
        me.tube([(.03 * s, -.64, 1.54), (.0, -.7, 1.46)], [.03, 0], '#201010', 'head', seg=5)
    def tri(p):
        k = 1 + .75 * p.z
        p.x *= k
        return p
    me.ball(grad('#63b83a', '#b8e85a', 1.5, 1.85), (0, -.5, 1.69), (.13, .13, .16), bone='head', seg=14, ring=10, deform=tri)
    me.object('mantis', rig)
    pair = lambda n: (n[4] == 'b') == n.endswith('L')
    clip(rig, 'idle', {'thorax': {0: {}, 30: {'r': (0, 5, 0)}, 60: {'r': (0, -5, 0)}, 90: {}}, 'head': {0: {}, 20: {'r': (0, 0, 26)}, 45: {'r': (0, 0, 26)}, 60: {'r': (0, 0, -26)}, 80: {'r': (0, 0, -26)}, 90: {}},
                       'arm_L': {0: {}, 30: {'r': (5, 0, 0)}, 90: {}}, 'arm_R': {0: {}, 60: {'r': (5, 0, 0)}, 90: {}}})
    clip(rig, 'move', {**gait(L, 16, 20, 12, pair), 'thorax': {0: {'r': (6, 0, 3)}, 8: {'r': (6, 0, -3)}, 16: {'r': (6, 0, 3)}}, 'head': {0: {'r': (-6, 0, 0)}, 8: {'r': (-4, 0, 0)}, 16: {'r': (-6, 0, 0)}}})
    st = {}
    for s, t in ((1, 'L'), (-1, 'R')):
        st['arm_' + t] = {0: {}, 13: {'r': (-55, 0, 20 * s)}, 15: {'r': (-55, 0, 20 * s)}, 18: {'r': (38, 0, -10 * s)}, 28: {}}
        st['blade_' + t] = {0: {}, 13: {'r': (-20, 0, 0)}, 18: {'r': (75, 0, 0)}, 28: {}}
        st['wing_' + t] = {0: {}, 13: {'r': (24, 0, 46 * s)}, 18: {'r': (10, 0, 20 * s)}, 28: {}}
    clip(rig, 'attack', {**st, 'thorax': {0: {}, 13: {'r': (-20, 0, 0)}, 15: {'r': (-20, 0, 0)}, 18: {'r': (30, 0, 0)}, 28: {}}, 'body': {0: {}, 13: {'l': (0, .12, 0)}, 18: {'l': (0, -.28, -.05)}, 28: {}}})
    clip(rig, 'hurt', {'thorax': {0: {}, 3: {'r': (-20, 0, 8)}, 10: {}}, 'head': {0: {}, 3: {'r': (-20, 0, 0)}, 10: {}}})
    clip(rig, 'death', {'root': {0: {}, 6: {'r': (-10, 0, 0)}, 14: {'r': (0, 40, 0), 'l': (-.35, 0, .05)}, 20: {'r': (0, 84, 0), 'l': (-.75, 0, .22)}, 30: {'r': (0, 82, 0), 'l': (-.75, 0, .22)}}, 'thorax': {0: {}, 14: {'r': (-10, 0, 0)}, 22: {'r': (45, 0, 0)}, 30: {'r': (45, 0, 0)}}})


def boar():
    L = legs({'leg_f': ((.42, -.62, .95), (.47, -.66, .5), (.46, -.62, .06)), 'leg_h': ((.4, .8, .9), (.46, .92, .5), (.44, .82, .06))}, 1)
    rig = make_rig('boar_rig', {'root': (None, (0, 0, 0)), 'body': ('root', (0, .4, .95)), 'hump': ('body', (0, -.35, 1.5)), 'head': ('body', (0, -.95, 1.15)), 'jaw': ('head', (0, -1.25, .85)),
                                'ear_L': ('head', (.32, -1.0, 1.5)), 'ear_R': ('head', (-.32, -1.0, 1.5)), 'tail': ('body', (0, 1.35, 1.15)), **leg_bones(L)})
    me = Mesh()
    fur = lambda p: mix(mix(rgb('#3a1f1c'), rgb('#7a4030'), (p.z - .4) / 1.1), rgb('#a35a3a'), max(0, noise.noise(p * 5)) * .8)
    def torso(p):
        k = 1 + .22 * max(0, -p.y) - .12 * max(0, p.y)
        p.x *= k
        p.z *= k + .08
        return p
    me.ball(fur, (0, .3, 1.05), (.66, 1.15, .62), bone='body', seg=30, ring=20, deform=torso)
    me.ball(fur, (0, -.35, 1.42), (.56, .62, .46), bone='hump', seg=20, ring=14)
    # Head, snout, brow
    me.ball(fur, (0, -1.12, 1.12), (.44, .5, .42), bone='head', seg=20, ring=14)
    me.tube([(0, -1.35, 1.05), (0, -1.68, .93), (0, -1.9, .9)], [.34, .25, .22], grad('#5a2c26', '#8f5040', .7, 1.25), 'head', seg=12)
    me.ball('#ff9a8a', (0, -1.91, .9), (.21, .06, .18), bone='head', seg=14, ring=8)
    me.tube([(0, -1.3, .8), (0, -1.6, .7), (0, -1.76, .72)], [.22, .16, .08], '#4a2420', 'jaw', seg=9)
    for s, t in ((1, 'L'), (-1, 'R')):
        me.ball('#3a1014', (.08 * s, -1.965, .9), (.04, .02, .055), bone='head', seg=8, ring=6)
        me.ball('#ff3b2e', (.27 * s, -1.47, 1.24), .075, bone='head', seg=10, ring=8, mat='gloss')
        me.ball('#fff2a0', (.29 * s, -1.53, 1.255), .032, bone='head', seg=8, ring=6, mat='gloss')
        me.tube([(.1 * s, -1.52, 1.3), (.27 * s, -1.5, 1.38), (.4 * s, -1.34, 1.48)], [.05, .08, .04], '#2a1412', 'head', seg=6)
        me.tube([(.2 * s, -1.6, .8), (.42 * s, -1.78, .78), (.5 * s, -1.98, 1.0), (.4 * s, -2.05, 1.28)], [.085, .08, .055, 0], grad('#d9b98a', '#fffbe8', .8, 1.2), 'head', seg=9, mat='gloss')
        me.tube([(.3 * s, -1.0, 1.42), (.5 * s, -1.0, 1.66), (.58 * s, -1.06, 1.86)], [.13, .11, 0], '#5a2c26', 'ear_' + t, seg=7, flat=.5)
    for n, (h, k, f) in L.items():
        me.tube([h, k, f + V((0, 0, .1))], [.25, .15, .12], fur, n, seg=9)
        me.tube([f + V((0, 0, .16)), f + V((0, -.03, -.06))], [.13, .16], '#1c1210', n, seg=9)
    me.tube([(0, 1.3, 1.2), (0, 1.55, 1.25), (0, 1.62, 1.05)], [.05, .035, .07], '#3a1f1c', 'tail', seg=6)
    # Bramble back: curling vines, thorns, leaves and berries.
    rnd = random.Random(7)
    def back(y, a):
        """Point on the back; a in degrees from vertical."""
        hump = math.exp(-((y + .35) / .55) ** 2)
        r, zc = .62 + .22 * hump, 1.08 + .12 * hump
        return V((math.sin(math.radians(a)) * r, y, zc + math.cos(math.radians(a)) * r))
    bone = lambda y: 'hump' if y < .1 else 'body'
    for a0, a1, y0, y1 in ((-62, 20, -.75, .95), (60, -24, -.8, 1.0), (-15, 55, -.7, 1.15), (15, -58, -.55, 1.2)):
        pts = []
        for i in range(13):
            u = i / 12
            p = back(y0 + (y1 - y0) * u, a0 + (a1 - a0) * u + 14 * math.sin(u * 9))
            pts.append(p + V((0, 0, .05 * math.sin(u * 14))))
        cut = next(i for i, p in enumerate(pts) if p.y >= .1)
        me.tube(pts[:cut + 1], [.03] + [.06] * cut, '#3f6b2a', 'hump', seg=6)
        me.tube(pts[cut:], [.06] * (12 - cut) + [.03], '#3f6b2a', 'body', seg=6)
    for _ in range(46):
        y, a = rnd.uniform(-.85, 1.15), rnd.uniform(-68, 68)
        p = back(y, a)
        n = V((p.x, 0, p.z - 1.0)).normalized()
        k = rnd.uniform(.22, .4) * (1.35 if abs(a) < 28 and y < .3 else 1)
        me.tube([p - n * .05, p + n * k * .55 + V((0, .05, 0)), p + n * k + V((0, .16, 0))], [.06, .04, 0], grad('#4a2a4a', '#ff5a6e', 1.3, 2.3), bone(y), seg=5)
    for _ in range(34):
        y, a = rnd.uniform(-.8, 1.1), rnd.uniform(-75, 75)
        p = back(y, a)
        n = V((p.x, 0, p.z - 1.0)).normalized()
        q = n.to_track_quat('Z', 'Y') @ Euler((rnd.uniform(-.6, .6), 1.0, rnd.uniform(0, 6))).to_quaternion()
        k = rnd.uniform(.16, .26)
        me.fan([(0, 0), (k * .5, k * .4), (k * .35, k), (0, k * 1.5), (-k * .35, k), (-k * .5, k * .4)], .015, rnd.choice(['#5fae3a', '#86cc4a', '#3f8a34']), bone(y), m=Matrix.LocRotScale(p + n * .05, q, V((1, 1, 1))))
    for _ in range(14):
        y, a = rnd.uniform(-.7, 1.0), rnd.uniform(-60, 60)
        p = back(y, a)
        me.ball('#e0285a', p + V((p.x, 0, p.z - 1)).normalized() * .07, .065, bone=bone(y), seg=8, ring=6, mat='gloss')
    me.object('boar', rig)
    diag = lambda n: (n[4] == 'f') == n.endswith('L')
    def walk(n, sw, bob, pitch=0):
        k = {}
        for l in L:
            a = sw if diag(l) else -sw
            k[l] = {0: {'r': (a, 0, 0)}, n // 4: {'r': (0, 0, 0), 'l': (0, 0, 0 if diag(l) else .08)}, n // 2: {'r': (-a, 0, 0)}, 3 * n // 4: {'r': (0, 0, 0), 'l': (0, 0, .08 if diag(l) else 0)}, n: {'r': (a, 0, 0)}}
        k['body'] = {0: {'r': (pitch, 0, 2)}, n // 4: {'l': (0, 0, bob), 'r': (pitch, 0, 0)}, n // 2: {'r': (pitch, 0, -2)}, 3 * n // 4: {'l': (0, 0, bob), 'r': (pitch, 0, 0)}, n: {'r': (pitch, 0, 2)}}
        return k
    clip(rig, 'idle', {'body': {0: {}, 30: {'s': (1.02, 1, 1.02)}, 60: {}}, 'head': {0: {}, 20: {'r': (6, 0, 5)}, 45: {'r': (-3, 0, -5)}, 60: {}}, 'ear_L': {0: {}, 24: {'r': (0, 14, 0)}, 28: {}, 60: {}}, 'tail': {0: {}, 15: {'r': (0, 0, 25)}, 30: {'r': (0, 0, -25)}, 60: {}}})
    clip(rig, 'move', {**walk(24, 20, .05), 'head': {0: {}, 12: {'r': (5, 0, 0)}, 24: {}}})
    # Windup: lowers its head and paws the ground.
    clip(rig, 'windup', {'body': {0: {}, 8: {'l': (0, .22, -.08), 'r': (8, 0, 0)}, 30: {'l': (0, .28, -.1), 'r': (9, 0, 0)}}, 'head': {0: {}, 8: {'r': (26, 0, 0)}, 14: {'r': (26, 0, 8)}, 20: {'r': (26, 0, -8)}, 30: {'r': (30, 0, 0)}},
                         'leg_fL': {0: {}, 6: {'r': (28, 0, 0), 'l': (0, 0, .14)}, 10: {'r': (-24, 0, 0)}, 16: {'r': (28, 0, 0), 'l': (0, 0, .14)}, 20: {'r': (-24, 0, 0)}, 26: {}, 30: {}}, 'hump': {0: {}, 10: {'s': 1.08}, 30: {'s': 1.14}}})
    clip(rig, 'charge', {**walk(10, 42, .1, 5), 'head': {0: {'r': (26, 0, 0)}, 5: {'r': (20, 0, 0)}, 10: {'r': (26, 0, 0)}}})
    clip(rig, 'stomp', {'body': {0: {}, 16: {'r': (-24, 0, 0), 'l': (0, .1, .1)}, 22: {'r': (-26, 0, 0), 'l': (0, .1, .12)}, 25: {'r': (7, 0, 0), 'l': (0, 0, -.12)}, 36: {}},
                        **{n: {0: {}, 16: {'r': (34, 0, 0), 'l': (0, 0, .72)}, 22: {'r': (36, 0, 0), 'l': (0, 0, .76)}, 25: {}, 36: {}} for n in ('leg_fL', 'leg_fR')}, 'head': {0: {}, 16: {'r': (-14, 0, 0)}, 25: {'r': (16, 0, 0)}, 36: {}}})
    clip(rig, 'recover', {'body': {0: {'l': (0, 0, -.1)}, 20: {'l': (0, 0, -.16), 'r': (0, 2, 0)}, 40: {'l': (0, 0, -.1)}}, 'head': {0: {'r': (24, 0, 0)}, 10: {'r': (28, 0, 14)}, 20: {'r': (22, 0, 0)}, 30: {'r': (28, 0, -14)}, 40: {'r': (24, 0, 0)}}, 'jaw': {0: {}, 10: {'r': (16, 0, 0)}, 20: {}, 30: {'r': (16, 0, 0)}, 40: {}}})
    clip(rig, 'hurt', {'body': {0: {}, 3: {'r': (0, 5, 0), 'l': (.06, .05, 0)}, 9: {}}, 'head': {0: {}, 3: {'r': (-14, 0, 12)}, 9: {}}})
    clip(rig, 'death', {'root': {0: {}, 10: {'r': (-8, 0, 0)}, 24: {'r': (0, 40, 0), 'l': (-.5, 0, .1)}, 34: {'r': (0, 86, 0), 'l': (-1, 0, .55)}, 38: {'r': (0, 80, 0), 'l': (-1, 0, .55)}, 48: {'r': (0, 84, 0), 'l': (-1, 0, .55)}}, 'head': {0: {}, 10: {'r': (-24, 0, 0)}, 34: {'r': (10, 0, 0)}, 48: {'r': (14, 0, 0)}}})


def salamander():
    L = legs({'leg_f': ((.15, -.2, .17), (.33, -.28, .2), (.38, -.38, 0)), 'leg_h': ((.15, .2, .17), (.33, .26, .2), (.38, .2, 0))}, 1)
    rig = make_rig('salamander_rig', {'root': (None, (0, 0, 0)), 'body': ('root', (0, 0, .2)), 'head': ('body', (0, -.32, .22)), 'tail': ('body', (0, .36, .2)), 'tip': ('tail', (0, .66, .2)), **leg_bones(L)})
    me = Mesh()
    leg_mesh(me, L, .055, '#3a1a1e')
    spots = [V((.1, -.12, .36)), V((-.09, .06, .37)), V((.09, .22, .35)), V((-.1, -.26, .34)), V((.17, .05, .27)), V((-.18, .2, .26)), V((-.17, -.08, .27))]
    def skin(p):
        if p.z < .13:
            return rgb('#ffb04a')
        return rgb('#ff7a1f') if any((p - c).length < .085 for c in spots) else mix(rgb('#2a1218'), rgb('#6a2a2e'), (p.z - .12) / .25)
    me.ball(skin, (0, 0, .22), (.21, .42, .16), bone='body', seg=20, ring=14)
    me.ball(skin, (0, -.45, .25), (.21, .2, .14), bone='head', seg=16, ring=10)
    me.tube([(0, .3, .22), (0, .5, .2), (0, .7, .2)], [.14, .1, .07], skin, 'tail', seg=9)
    me.tube([(0, .68, .2), (0, .8, .26), (.03, .9, .42), (0, .94, .62)], [.075, .11, .075, 0], grad('#ffe66a', '#ff4a14', .24, .58), 'tip', seg=8, mat='gloss')
    for s in (1, -1):
        me.tube([(.05 * s, .74, .25), (.1 * s, .86, .36), (.12 * s, .9, .48)], [.05, .05, 0], grad('#ffd24a', '#ff5a14', .26, .46), 'tip', seg=6, mat='gloss')
        me.ball('#ffc23a', (.135 * s, -.47, .35), .07, bone='head', seg=10, ring=8, mat='gloss')
        me.ball('#120a0c', (.15 * s, -.525, .365), (.032, .025, .042), bone='head', seg=8, ring=6, mat='gloss')
    for i in range(4):
        y = -.22 + i * .15
        me.tube([(0, y, .35), (0, y + .05, .47 - .02 * i)], [.045, 0], grad('#ff5a14', '#ffe66a', .36, .47), 'body', seg=5, mat='gloss')
    me.object('salamander', rig)
    diag = lambda n: (n[4] == 'f') == n.endswith('L')
    clip(rig, 'idle', {'body': {0: {}, 30: {'s': (1.04, 1, 1.05)}, 60: {}}, 'tail': {0: {'r': (0, 0, 10)}, 30: {'r': (0, 0, -10)}, 60: {'r': (0, 0, 10)}}, 'tip': {0: {}, 10: {'s': 1.15}, 20: {}, 32: {'s': 1.2}, 46: {}, 60: {}}, 'head': {0: {}, 20: {'r': (0, 0, 14)}, 44: {'r': (0, 0, -12)}, 60: {}}})
    clip(rig, 'move', {**gait(L, 12, 34, 14, diag), 'body': {0: {'r': (0, 0, 9)}, 6: {'r': (0, 0, -9)}, 12: {'r': (0, 0, 9)}}, 'tail': {0: {'r': (0, 0, -24)}, 6: {'r': (0, 0, 24)}, 12: {'r': (0, 0, -24)}}})
    clip(rig, 'hurt', {'body': {0: {}, 3: {'l': (0, .06, .09), 'r': (-16, 0, 0)}, 9: {}}, 'tip': {0: {}, 3: {'s': 1.6}, 9: {}}})
    clip(rig, 'death', {'root': {0: {}, 7: {'r': (0, 95, 0), 'l': (0, 0, .3)}, 14: {'r': (0, 180, 0), 'l': (0, 0, .4)}, 24: {'r': (0, 180, 0), 'l': (0, 0, .4)}}, 'tip': {0: {}, 24: {'s': .35}}})


def moth():
    rig = make_rig('moth_rig', {'root': (None, (0, 0, 0)), 'body': ('root', (0, 0, .26)), 'head': ('body', (0, -.2, .34)), 'wing_L': ('body', (.08, 0, .36)), 'wing_R': ('body', (-.08, 0, .36)), 'hind_L': ('body', (.07, .12, .33)), 'hind_R': ('body', (-.07, .12, .33))})
    me = Mesh()
    fuzz = lambda p: p * (1 + .09 * noise.noise(p * 7))
    band = lambda p: rgb('#ffd98a') if math.sin(p.y * 26) > .25 else rgb('#fff8ea')
    me.ball(band, (0, .14, .25), (.15, .27, .14), bone='body', seg=16, ring=12, deform=fuzz)
    me.ball('#ffffff', (0, -.06, .3), (.19, .17, .17), bone='body', seg=16, ring=10, deform=fuzz)
    me.ball('#f6e6ff', (0, -.24, .33), (.13, .11, .12), bone='head', seg=12, ring=9)
    for s, t in ((1, 'L'), (-1, 'R')):
        m = Matrix.Translation(V((.08 * s, -.02, .37))) @ Matrix.Diagonal((s, 1, 1, 1)) @ Euler((math.radians(-78), 0, math.radians(6))).to_matrix().to_4x4()
        c0 = V((.42 * s, .0, .42))
        def col(p, c0=c0):
            d = (p - c0).length
            return rgb('#5a4ac0') if d < .09 else rgb('#ffc23a') if d < .16 else mix(rgb('#cbb8ff'), rgb('#ffffff'), abs(p.x) * 1.6)
        # Rings of triangles give the eyespot somewhere to live.
        outline = [(0, 0), (.16, .2), (.42, .34), (.68, .3), (.72, .1), (.56, -.1), (.3, -.18), (.1, -.12)]
        vs, fs, R = [], [], 5
        cx, cz = .4, .08
        for j in range(R + 1):
            for x, z in outline:
                k = j / R
                vs += [(cx + (x - cx) * k, y, cz + (z - cz) * k) for y in (-.012, .012)]
        n = len(outline)
        idx = lambda j, i, l: (j * n + i % n) * 2 + l
        for j in range(R):
            for i in range(n):
                fs.append([idx(j, i, 0), idx(j + 1, i, 0), idx(j + 1, i + 1, 0), idx(j, i + 1, 0)])
                fs.append([idx(j, i, 1), idx(j, i + 1, 1), idx(j + 1, i + 1, 1), idx(j + 1, i, 1)])
        me.add(vs, fs, col, 'wing_' + t, m=m, smooth=False)
        m2 = Matrix.Translation(V((.07 * s, .12, .34))) @ Matrix.Diagonal((s, 1, 1, 1)) @ Euler((math.radians(-80), 0, math.radians(-26))).to_matrix().to_4x4()
        me.fan([(0, 0), (.2, .16), (.42, .12), (.46, -.06), (.3, -.2), (.1, -.12)], .014, lambda p: mix(rgb('#ffe2a0'), rgb('#b9a4f6'), abs(p.x) * 2.2), 'hind_' + t, m=m2)
        eye(me, (.085 * s, -.31, .36), .048, 'head', '#2a1a4a')
        P = [V((.05 * s, -.3, .43)), V((.12 * s, -.4, .56)), V((.24 * s, -.44, .62))]
        me.tube(P, [.014, .012, .008], '#8f7ae0', 'head', seg=4)
        for k in range(4):
            a = P[0].lerp(P[2], .3 + k * .22) + V((0, -.02, .05))
            me.tube([a, a + V((.03 * s, -.07, .05))], [.011, .003], '#ffc23a', 'head', seg=4)
        for y in (-.1, .04):
            me.tube([(.08 * s, y, .18), (.14 * s, y - .02, .1), (.15 * s, y - .05, .0)], [.022, .018, .012], '#8f7ae0', 'body', seg=5)
    me.object('moth', rig)
    def flap(n, a, b):
        k = {}
        for s, t in ((1, 'L'), (-1, 'R')):
            k['wing_' + t] = {0: {'r': (0, -a * s, 0)}, n // 2: {'r': (0, b * s, 0)}, n: {'r': (0, -a * s, 0)}}
            k['hind_' + t] = {0: {'r': (0, -a * .7 * s, 0)}, n // 2: {'r': (0, b * .7 * s, 0)}, n: {'r': (0, -a * .7 * s, 0)}}
        k['body'] = {0: {'l': (0, 0, -.03)}, n // 2: {'l': (0, 0, .04)}, n: {'l': (0, 0, -.03)}}
        return k
    clip(rig, 'idle', flap(16, 44, 22))
    clip(rig, 'move', flap(8, 58, 34))
    clip(rig, 'hurt', {'body': {0: {}, 3: {'l': (0, .1, .06), 'r': (-26, 0, 0)}, 9: {}}, 'wing_L': {0: {}, 3: {'r': (0, -70, 0)}, 9: {}}, 'wing_R': {0: {}, 3: {'r': (0, 70, 0)}, 9: {}}})
    clip(rig, 'death', {'root': {0: {}, 8: {'r': (0, 60, 60), 'l': (0, 0, .2)}, 16: {'r': (0, 172, 120), 'l': (0, 0, .5)}, 24: {'r': (0, 180, 130), 'l': (0, 0, .46)}}, 'wing_L': {0: {}, 24: {'r': (0, -24, 0)}}, 'wing_R': {0: {}, 24: {'r': (0, 24, 0)}}})


def scorpion():
    L = legs({'leg_a': ((.26, -.2, .3), (.6, -.34, .42), (.78, -.46, 0)), 'leg_b': ((.28, .04, .3), (.66, .04, .44), (.86, .04, 0)), 'leg_c': ((.26, .28, .3), (.6, .42, .42), (.78, .58, 0))}, 1)
    T = [V((0, .5, .36)), V((0, .92, .5)), V((0, 1.12, .92)), V((0, .98, 1.36)), V((0, .6, 1.6)), V((0, .3, 1.5))]
    rig = make_rig('scorpion_rig', {'root': (None, (0, 0, 0)), 'body': ('root', (0, 0, .3)), 'tail_a': ('body', tuple(T[0])), 'tail_b': ('tail_a', tuple(T[2])), 'sting': ('tail_b', tuple(T[4])),
                                    'claw_L': ('body', (.28, -.42, .3)), 'claw_R': ('body', (-.28, -.42, .3)), **leg_bones(L, 'body')})
    me = Mesh()
    shell = lambda p: mix(rgb('#34121a'), rgb('#a8322a'), (p.z - .15) / .4)
    leg_mesh(me, L, .055, grad('#ff8a3a', '#5a1c20', 0, .42))
    for y, w, h in ((-.34, .33, .19), (-.1, .38, .22), (.14, .36, .21), (.36, .28, .18)):
        me.ball(shell, (0, y, .33), (w, .19, h), bone='body', seg=16, ring=10)
        me.tube([(-w * .62, y + .1, .47), (0, y + .12, .33 + h * .98), (w * .62, y + .1, .47)], [.012, .03, .012], '#ff9a3a', 'body', seg=5, mat='gloss')
    r = [.15, .15, .14, .125, .11]
    for i in range(5):
        a, b = T[i], T[i + 1]
        bone = 'tail_a' if i < 2 else 'tail_b' if i < 4 else 'sting'
        me.ball(shell if i < 1 else (lambda p: mix(rgb('#5a1c20'), rgb('#c2442e'), noise.noise(p * 4) + .5)), (a + b) / 2, (r[i], r[i] * 1.15, (b - a).length * .58), bone=bone, seg=12, ring=8, m=None, rot=tuple(math.degrees(x) for x in (b - a).to_track_quat('Z', 'Y').to_euler()))
    me.ball('#ffb52e', (0, .26, 1.46), (.13, .15, .14), bone='sting', seg=12, ring=8, mat='gloss')
    me.tube([(0, .2, 1.4), (0, .04, 1.28), (0, -.02, 1.06)], [.085, .05, 0], grad('#fff2b0', '#ff7a1f', 1.06, 1.4), 'sting', seg=8, mat='gloss')
    for s, t in ((1, 'L'), (-1, 'R')):
        me.tube([(.26 * s, -.4, .32), (.52 * s, -.56, .36), (.56 * s, -.8, .32)], [.08, .09, .08], '#8a2a28', 'claw_' + t, seg=8)
        me.ball(grad('#7a2024', '#e0563a', .2, .5), (.55 * s, -.95, .33), (.17, .24, .15), bone='claw_' + t, seg=14, ring=9)
        for d in (.09, -.09):
            me.tube([(.55 * s + d, -1.08, .33), (.55 * s + d * 1.7, -1.28, .34), (.55 * s + d * .3, -1.46, .34)], [.085, .065, 0], grad('#ffe0b0', '#d8502e', .2, .42), 'claw_' + t, seg=7)
        eye(me, (.09 * s, -.5, .44), .05, 'body', '#ffe14a', False)
        me.ball('#1a0a0c', (.095 * s, -.545, .45), .024, bone='body', seg=6, ring=5, mat='gloss')
    me.object('scorpion', rig)
    alt = lambda n: ((ord(n[4]) - 97) % 2 == 0) == n.endswith('L')
    clip(rig, 'idle', {'tail_a': {0: {}, 30: {'r': (5, 0, 4)}, 60: {}}, 'tail_b': {0: {}, 30: {'r': (-6, 0, 0)}, 60: {}}, 'claw_L': {0: {}, 18: {'r': (0, 0, 10)}, 30: {}, 60: {}}, 'claw_R': {0: {}, 40: {'r': (0, 0, -10)}, 52: {}, 60: {}}})
    clip(rig, 'move', {**gait(L, 12, 18, 12, alt), 'tail_a': {0: {'r': (0, 0, 6)}, 6: {'r': (0, 0, -6)}, 12: {'r': (0, 0, 6)}}})
    clip(rig, 'attack', {'body': {0: {}, 12: {'l': (0, .14, -.06), 'r': (-6, 0, 0)}, 16: {'l': (0, -.2, 0), 'r': (6, 0, 0)}, 26: {}}, 'tail_a': {0: {}, 12: {'r': (-24, 0, 0)}, 16: {'r': (44, 0, 0)}, 19: {'r': (44, 0, 0)}, 26: {}},
                         'tail_b': {0: {}, 12: {'r': (-14, 0, 0)}, 16: {'r': (34, 0, 0)}, 19: {'r': (34, 0, 0)}, 26: {}}, 'claw_L': {0: {}, 12: {'r': (0, 0, 30)}, 16: {'r': (0, 0, -14)}, 26: {}}, 'claw_R': {0: {}, 12: {'r': (0, 0, -30)}, 16: {'r': (0, 0, 14)}, 26: {}}})
    clip(rig, 'hurt', {'body': {0: {}, 3: {'l': (0, .12, -.06), 'r': (-10, 0, 0)}, 9: {}}, 'tail_a': {0: {}, 3: {'r': (-18, 0, 0)}, 9: {}}})
    clip(rig, 'death', {'root': {0: {}, 8: {'r': (0, 60, 0), 'l': (0, 0, .4)}, 16: {'r': (0, 178, 0), 'l': (0, 0, .62)}, 26: {'r': (0, 180, 0), 'l': (0, 0, .6)}}, 'tail_a': {0: {}, 16: {'r': (-60, 0, 0)}, 26: {'r': (-66, 0, 0)}}, 'tail_b': {0: {}, 16: {'r': (-40, 0, 0)}, 26: {'r': (-44, 0, 0)}},
                        **{n: {0: {}, 14: {}, 26: {'r': (0, 30 if n.endswith('L') else -30, 0)}} for n in L}})


def hornet():
    rig = make_rig('hornet_rig', {'root': (None, (0, 0, 0)), 'body': ('root', (0, 0, .5)), 'head': ('body', (0, -.34, .58)), 'abdomen': ('body', (0, .22, .5)), 'legs': ('body', (0, 0, .36)), 'wing_L': ('body', (.1, 0, .72)), 'wing_R': ('body', (-.1, 0, .72))})
    me = Mesh()
    me.ball(grad('#3a2f6a', '#8f86d8', .3, .75), (0, -.02, .54), (.24, .29, .23), bone='body', seg=16, ring=12, deform=lambda p: p * (1 + .06 * noise.noise(p * 8)))
    bands = lambda p: rgb('#ffd23a') if math.sin((p.y - .2) * 19) > 0 else rgb('#241d4a')
    def taper(p):
        k = 1 - .38 * max(0, p.y) ** 2
        return V((p.x * k, p.y, p.z * k))
    me.ball(bands, (0, .6, .46), (.25, .43, .24), rot=(-14, 0, 0), bone='abdomen', seg=18, ring=20, deform=taper)
    me.tube([(0, .98, .37), (0, 1.14, .3), (0, 1.32, .2)], [.075, .045, 0], grad('#fff6d0', '#ff8a3a', .2, .4), 'abdomen', seg=7, mat='gloss')
    me.ball(grad('#e0a01a', '#ffe27a', .4, .75), (0, -.42, .58), (.2, .16, .19), bone='head', seg=14, ring=10)
    for s, t in ((1, 'L'), (-1, 'R')):
        me.ball('#5a1030', (.14 * s, -.48, .64), (.085, .09, .13), bone='head', seg=12, ring=8, mat='gloss')
        me.ball('#ffffff', (.16 * s, -.56, .7), .025, bone='head', seg=6, ring=5, mat='gloss')
        me.tube([(.06 * s, -.5, .72), (.12 * s, -.66, .88), (.2 * s, -.84, .86)], [.024, .018, .01], '#241d4a', 'head', seg=5)
        me.tube([(.07 * s, -.54, .47), (.1 * s, -.66, .4), (.02 * s, -.7, .34)], [.045, .032, 0], '#ff8a3a', 'head', seg=6)
        for y, a in ((-.14, -.14), (.02, 0), (.16, .14)):
            me.tube([(.12 * s, y, .38), (.36 * s, y + a, .32), (.42 * s, y + a * 1.6, 0)], [.036, .03, .012], '#ffb52e', 'legs', seg=5)
        for k, (yaw, L) in enumerate(((10, .95), (-24, .66))):
            m = Matrix.Translation(V((.1 * s, .02 + .1 * k, .72))) @ Matrix.Diagonal((s, 1, 1, 1)) @ Euler((math.radians(-72), 0, math.radians(-yaw))).to_matrix().to_4x4()
            me.fan([(0, 0), (L * .3, .12), (L * .75, .17), (L, .06), (L * .8, -.08), (L * .3, -.06)], .012, lambda p: mix(rgb('#c9f2ff'), rgb('#ffffff'), abs(p.x)), 'wing_' + t, m=m)
    me.object('hornet', rig)
    def buzz(n, a=34):
        reps = range(0, n + 1, 2)
        return {'wing_L': {f: {'r': (0, -a if (f // 2) % 2 else a * .6, 0)} for f in reps}, 'wing_R': {f: {'r': (0, a if (f // 2) % 2 else -a * .6, 0)} for f in reps}}
    clip(rig, 'idle', {**buzz(32), 'body': {0: {}, 16: {'l': (0, 0, .07)}, 32: {}}, 'abdomen': {0: {}, 16: {'r': (8, 0, 0)}, 32: {}}, 'legs': {0: {}, 16: {'r': (8, 0, 0)}, 32: {}}})
    clip(rig, 'move', {**buzz(16), 'body': {0: {'r': (12, 0, 0)}, 8: {'r': (15, 0, 3), 'l': (0, 0, .05)}, 16: {'r': (12, 0, 0)}}, 'legs': {0: {'r': (28, 0, 0)}, 16: {'r': (28, 0, 0)}}})
    clip(rig, 'attack', {**buzz(24, 44), 'body': {0: {}, 11: {'r': (-34, 0, 0), 'l': (0, .2, .14)}, 14: {'r': (20, 0, 0), 'l': (0, -.2, 0)}, 24: {}}, 'abdomen': {0: {}, 11: {'r': (-60, 0, 0)}, 14: {'r': (-84, 0, 0), 's': (1, 1.1, 1)}, 24: {}}})
    clip(rig, 'hurt', {**buzz(8), 'body': {0: {}, 3: {'l': (0, .14, .04), 'r': (-24, 0, 10)}, 8: {}}})
    clip(rig, 'death', {'root': {0: {}, 8: {'r': (0, 80, 40), 'l': (0, 0, .4)}, 16: {'r': (0, 176, 60), 'l': (0, 0, .92)}, 26: {'r': (0, 180, 60), 'l': (0, 0, .9)}}, 'abdomen': {0: {}, 26: {'r': (-44, 0, 0)}}})


ALL = {'beetle': (beetle, 1.6, .3), 'frog': (frog, 1.6, .3), 'spider': (spider, 2.2, .4), 'mantis': (mantis, 3.6, .95), 'boar': (boar, 5.2, 1.0),
       'salamander': (salamander, 2.0, .3), 'moth': (moth, 2.0, .35), 'scorpion': (scorpion, 3.6, .7), 'hornet': (hornet, 3.0, .6)}


def build(n):
    reset()
    fn, size, z = ALL[n]
    fn()
    save(n)
    export(n)
    shots = os.environ.get('EVOX_SHOTS')
    if shots:
        d = size * 2.4
        preview(os.path.join(shots, n + '_a.png'), 300, (0, 0, z), d, 35, 18)
        preview(os.path.join(shots, n + '_b.png'), 300, (0, 0, z), d, 90, 8)
        preview(os.path.join(shots, n + '_c.png'), 300, (0, 0, z), d, 200, 50)
        rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
        for tag, act, fr in (('d', 'move', 3), ('e', {'beetle': 'hurt', 'frog': 'hop', 'boar': 'stomp', 'salamander': 'hurt', 'moth': 'hurt'}.get(n, 'attack'), {'beetle': 3, 'frog': 5, 'spider': 7, 'mantis': 13, 'boar': 20, 'salamander': 3, 'moth': 3, 'scorpion': 15, 'hornet': 13}[n]), ('f', 'death', 60)):
            a = bpy.data.actions[act]
            rig.animation_data.action = a
            rig.animation_data.action_slot = a.slots[0]
            bpy.context.scene.frame_set(fr)
            preview(os.path.join(shots, f'{n}_{tag}.png'), 300, (0, 0, z), d, 35, 18)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for n in args or ALL:
        build(n)
