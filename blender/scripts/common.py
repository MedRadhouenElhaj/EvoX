"""Shared EvoX modelling, rigging and export helpers.

Contract: 1 unit = 1 m, origin on the ground, +Z up, -Y forward in Blender.
The glTF export is Y-up, so forward becomes +Z in Three.js.
Every bone points straight up, so clips can be written in world axes.
"""
import math, os, random
import bpy, bmesh
from mathutils import Matrix, Vector, Euler, noise

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SOURCE = os.path.join(ROOT, 'blender', 'source')
MODELS = os.path.join(ROOT, 'public', 'models')
PREVIEWS = os.path.join(ROOT, 'public', 'previews')
FPS = 30


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.fps = FPS
    s.unit_settings.system = 'METRIC'
    s.unit_settings.scale_length = 1.0


def rgb(h):
    h = h.lstrip('#')
    def lin(c):
        c /= 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(lin(int(h[i:i + 2], 16)) for i in (0, 2, 4))


def mix(a, b, t):
    t = max(0, min(1, t))
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def grad(lo, hi, z0, z1):
    """Vertical gradient colour function."""
    a, b = rgb(lo), rgb(hi)
    return lambda p: mix(a, b, (p.z - z0) / (z1 - z0))


def material(name):
    """jelly / palette / gloss. All read vertex colour, so no textures are needed."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.use_backface_culling = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    c = nt.nodes.new('ShaderNodeVertexColor')
    c.layer_name = 'Col'
    nt.links.new(c.outputs['Color'], b.inputs['Base Color'])
    rough, coat = {'jelly': (.22, 1), 'gloss': (.12, 0), 'palette': (.75, 0)}[name]
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .08
    return m


def xf(loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1)):
    if isinstance(scale, (int, float)):
        scale = (scale,) * 3
    return Matrix.LocRotScale(Vector(loc), Euler([math.radians(r) for r in rot]), Vector(scale))


class Mesh:
    """Collects parts, then writes one mesh with vertex colours and bone weights."""

    def __init__(self):
        self.v, self.c, self.w, self.f = [], [], [], []

    def add(self, verts, faces, col, bone=None, mat='palette', smooth=True, m=None):
        o = len(self.v)
        # Mirrored transforms flip winding, so flip it back.
        flip = m is not None and m.determinant() < 0
        for p in verts:
            p = Vector(p)
            if m is not None:
                p = m @ p
            self.v.append(p)
            self.c.append(col(p) if callable(col) else (rgb(col) if isinstance(col, str) else col))
            self.w.append(bone(p) if callable(bone) else {bone: 1.0} if bone else {})
        for f in faces:
            f = [i + o for i in f]
            self.f.append((f[::-1] if flip else f, mat, smooth))

    def from_bm(self, bm, col, bone, mat, smooth, m, deform=None):
        if deform:
            for v in bm.verts:
                v.co = deform(v.co.copy())
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.verts.index_update()
        vs = [v.co.copy() for v in bm.verts]
        fs = [[v.index for v in f.verts] for f in bm.faces]
        bm.free()
        self.add(vs, fs, col, bone, mat, smooth, m)

    def ball(self, col, loc=(0, 0, 0), scale=1, rot=(0, 0, 0), bone=None, seg=12, ring=8, mat='palette', smooth=True, deform=None, m=None):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=ring, radius=1)
        t = xf(loc, rot, scale)
        self.from_bm(bm, col, bone, mat, smooth, m @ t if m is not None else t, deform)

    def ico(self, col, loc=(0, 0, 0), scale=1, rot=(0, 0, 0), bone=None, sub=2, mat='palette', smooth=False, deform=None, m=None):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
        t = xf(loc, rot, scale)
        self.from_bm(bm, col, bone, mat, smooth, m @ t if m is not None else t, deform)

    def tube(self, pts, radii, col, bone=None, seg=7, mat='palette', smooth=True, m=None, flat=1.0):
        """Swept tube. A zero end radius makes a point. flat squashes one axis."""
        pts = [Vector(p) for p in pts]
        n = len(pts)
        if isinstance(radii, (int, float)):
            radii = [radii] * n
        vs, fs = [], []
        up = Vector((0, 0, 1))
        side = None
        for i, p in enumerate(pts):
            d = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            if side is None:
                side = d.cross(up if abs(d.z) < .95 else Vector((0, 1, 0))).normalized()
            else:
                side = (side - d * side.dot(d)).normalized()
            other = d.cross(side)
            r = max(radii[i], .001)
            for k in range(seg):
                a = 2 * math.pi * k / seg
                vs.append(p + side * math.cos(a) * r + other * math.sin(a) * r * flat)
        for i in range(n - 1):
            for k in range(seg):
                a, b = i * seg + k, i * seg + (k + 1) % seg
                fs.append([a, b, b + seg, a + seg])
        fs.append(list(range(seg))[::-1])
        fs.append([(n - 1) * seg + k for k in range(seg)])
        self.add(vs, fs, col, bone, mat, smooth, m)

    def fan(self, outline, thick, col, bone=None, mat='palette', m=None, smooth=False):
        """Closed blade: outline points (x, z) round a pivot at the first point."""
        n = len(outline)
        cx = sum(p[0] for p in outline) / n
        cz = sum(p[1] for p in outline) / n
        vs = [(x, 0, z) for x, z in outline] + [(cx, -thick, cz), (cx, thick, cz)]
        fs = []
        area = sum(outline[i][0] * outline[(i + 1) % n][1] - outline[(i + 1) % n][0] * outline[i][1] for i in range(n))
        for i in range(n):
            j = (i + 1) % n
            a, b = (i, j) if area > 0 else (j, i)
            fs.append([a, b, n])
            fs.append([b, a, n + 1])
        self.add(vs, fs, col, bone, mat, smooth, m)

    def object(self, name, rig=None):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], [f for f, _, _ in self.f])
        names = []
        for _, mt, _ in self.f:
            if mt not in names:
                names.append(mt)
        for n in names:
            me.materials.append(material(n))
        me.polygons.foreach_set('material_index', [names.index(mt) for _, mt, _ in self.f])
        me.polygons.foreach_set('use_smooth', [s for _, _, s in self.f])
        at = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        at.data.foreach_set('color', [x for c in self.c for x in (*c, 1.0)])
        me.color_attributes.active_color = at
        me.validate()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        if rig:
            groups = {b.name: ob.vertex_groups.new(name=b.name) for b in rig.data.bones}
            for i, w in enumerate(self.w):
                for b, x in (w or {'root': 1}).items():
                    groups[b].add([i], x, 'REPLACE')
            ob.parent = rig
            ob.modifiers.new('Armature', 'ARMATURE').object = rig
        return ob


def make_rig(name, bones):
    """bones: {name: (parent, (x, y, z))}. All point up."""
    arm = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for n, (parent, head) in bones.items():
        b = arm.edit_bones.new(n)
        b.head = head
        b.tail = Vector(head) + Vector((0, 0, .2))
        b.roll = 0
        if parent:
            b.parent = arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    for pb in ob.pose.bones:
        pb.rotation_mode = 'XYZ'
    return ob


def clip(rig, name, keys):
    """keys: {bone: {frame: {'l': loc, 'r': degrees, 's': scale}}} in world axes."""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    ad = rig.animation_data_create()
    ad.action = act
    for bone, frames in keys.items():
        pb = rig.pose.bones[bone]
        for f, k in frames.items():
            x, y, z = k.get('l', (0, 0, 0))
            pb.location = (x, z, -y)
            x, y, z = k.get('r', (0, 0, 0))
            pb.rotation_euler = [math.radians(a) for a in (x, z, -y)]
            s = k.get('s', (1, 1, 1))
            if isinstance(s, (int, float)):
                s = (s, s, s)
            pb.scale = (s[0], s[2], s[1])
            for path in ('location', 'rotation_euler', 'scale'):
                pb.keyframe_insert(path, frame=f)
    ad.action = None
    for pb in rig.pose.bones:
        pb.location, pb.rotation_euler, pb.scale = (0, 0, 0), (0, 0, 0), (1, 1, 1)
    return act


def save(name):
    os.makedirs(SOURCE, exist_ok=True)
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(SOURCE, name + '.blend'), compress=True)


def export(name, animated=True):
    os.makedirs(MODELS, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(MODELS, name + '.glb'), export_format='GLB', export_yup=True,
        export_apply=not animated, export_animations=animated, export_animation_mode='ACTIONS',
        export_optimize_animation_size=True, export_materials='EXPORT', export_texcoords=False,
        export_cameras=False, export_lights=False, export_skins=animated, export_morph=False)


def preview(path, size=320, target=(0, 0, .5), dist=3.2, az=28, el=24, bg=None, fov=30):
    s = bpy.context.scene
    if 'cam' not in bpy.data.objects:
        cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
        s.collection.objects.link(cam)
        for n, r, e, c in (('key', (48, 0, 35), 3.6, (1, .95, .85)), ('fill', (60, 0, -70), 1.3, (.7, .85, 1)), ('rim', (-60, 0, 190), 2.2, (.8, 1, .95))):
            l = bpy.data.lights.new(n, 'SUN')
            l.energy, l.color = e, c
            o = bpy.data.objects.new(n, l)
            o.rotation_euler = [math.radians(a) for a in r]
            s.collection.objects.link(o)
        w = bpy.data.worlds.new('w')
        s.world = w
        w.use_nodes = True
        w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .75, .8, 1)
        w.node_tree.nodes['Background'].inputs[1].default_value = .7
    cam = bpy.data.objects['cam']
    s.camera = cam
    cam.data.angle = math.radians(fov)
    a, e = math.radians(az), math.radians(el)
    t = Vector(target)
    cam.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    cam.rotation_euler = (t - cam.location).to_track_quat('-Z', 'Y').to_euler()
    s.render.engine = 'BLENDER_EEVEE'
    s.render.resolution_x = s.render.resolution_y = size
    s.render.film_transparent = bg is None
    s.view_settings.view_transform = 'Standard'
    s.render.image_settings.file_format = 'WEBP' if path.endswith('webp') else 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.filepath = path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.render.render(write_still=True)
