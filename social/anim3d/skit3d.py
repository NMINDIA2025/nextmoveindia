"""3D cartoon skit scene (Blender, free). Characters: Coach Riya and Aarav (original designs).
Run: python3 skit3d.py skits.json skitId outdir  (outdir has timeline.json from ../anim/synth.py)
Env: RW, RH (size), FPSR (keyframe fps), SAMPLES, ONLY (comma list of seconds -> render stills only), TMAX.
Writes PNG frames to outdir/f3d/f_0001.png ... for t = 0 .. takeStart."""
import bpy, math, os, sys, json, random
from mathutils import Vector
random.seed(3)
skits, sid, outdir = sys.argv[-3], sys.argv[-2], sys.argv[-1]
SK = [s for s in json.load(open(skits)) if s['id'] == sid][0]
TL = json.load(open(os.path.join(outdir, 'timeline.json')))
W, H = int(os.environ.get('RW', 540)), int(os.environ.get('RH', 960))
FPS = int(os.environ.get('FPSR', 12)); SAMPLES = int(os.environ.get('SAMPLES', 24))
TMAX = float(os.environ.get('TMAX', TL['takeStart'] + 0.3))
ONLY = [float(x) for x in os.environ['ONLY'].split(',')] if os.environ.get('ONLY') else None
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES
sc.cycles.use_denoising = True; sc.cycles.max_bounces = 3; sc.cycles.diffuse_bounces = 2; sc.cycles.glossy_bounces = 2
sc.cycles.transmission_bounces = 0; sc.cycles.volume_bounces = 0
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.fps = FPS
sc.render.image_settings.file_format = 'PNG'
sc.view_settings.view_transform = 'Standard'; sc.view_settings.exposure = -0.2

def hexc(h):
    h = h.lstrip('#'); r, g, b = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(r), f(g), f(b), 1)
def mat(name, col, rough=0.5, emit=0.0, sss=0.0, metal=0.0, coat=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = hexc(col); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.2)
        b.inputs['Subsurface Scale'].default_value = 0.08
    if coat: b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = hexc(col); b.inputs['Emission Strength'].default_value = emit
    return m
def smooth(o):
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth(); o.select_set(False)
def sphere(name, r, loc, scale=(1, 1, 1), m=None, parent=None, seg=40):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=seg, ring_count=seg // 2); o = bpy.context.object; o.name = name
    o.scale = scale; smooth(o)
    if m: o.data.materials.append(m)
    if parent: o.parent = parent
    return o
def cyl(name, r, d, loc, m, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d, location=loc, rotation=rot, vertices=40); o = bpy.context.object; o.name = name; smooth(o)
    o.data.materials.append(m)
    if parent: o.parent = parent
    return o
def empty(name, loc, parent=None):
    o = bpy.data.objects.new(name, None); sc.collection.objects.link(o); o.location = loc
    if parent: o.parent = parent
    return o

TH = {'class': dict(wall='#3558A0', floor='#8A5A32', key=(1.0, 0.86, 0.7), rim='#6FA8FF', board='#17503E'),
      'home':  dict(wall='#C98F5E', floor='#7A4B2B', key=(1.0, 0.8, 0.6), rim='#FFC58A', board='#6B4A2E'),
      'stage': dict(wall='#4A2380', floor='#2B1B12', key=(0.95, 0.85, 1.0), rim='#B07CFF', board='#17503E')}[SK.get('theme', 'class')]

# ---------- set ----------
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, 0)); fl = bpy.context.object; fl.data.materials.append(mat('floor', TH['floor'], rough=0.55))
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 3.6, 5), rotation=(math.pi / 2, 0, 0)); wl = bpy.context.object; wl.data.materials.append(mat('wall', TH['wall'], rough=0.9))
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.9, 3.5, 0.15)); sk = bpy.context.object; sk.scale = (14, 0.1, 0.3); sk.data.materials.append(mat('skirt', '#E87524', rough=0.5))
# blackboard
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.1, 3.5, 2.05)); fr = bpy.context.object; fr.scale = (2.2, 0.08, 1.3); fr.data.materials.append(mat('frame', '#C48A4A', rough=0.5))
bpy.ops.mesh.primitive_cube_add(size=1, location=(0.1, 3.44, 2.05)); bd = bpy.context.object; bd.scale = (2.0, 0.04, 1.1); bd.data.materials.append(mat('board', TH['board'], rough=0.95))
tc = bpy.data.curves.new('bt', 'FONT'); tc.body = SK.get('board', 'Speak up!'); tc.size = 0.42; tc.align_x = 'CENTER'; tc.extrude = 0.01
bt = bpy.data.objects.new('bt', tc); sc.collection.objects.link(bt); bt.location = (0.1, 3.4, 1.9); bt.rotation_euler = (math.pi / 2, 0, 0)
bt.data.materials.append(mat('chalk', '#FFF8EC', rough=0.9, emit=0.6))
# window
bpy.ops.mesh.primitive_cube_add(size=1, location=(-1.95, 3.5, 2.2)); wf = bpy.context.object; wf.scale = (1.3, 0.08, 1.6); wf.data.materials.append(mat('wf', '#F5BC42', rough=0.5))
bpy.ops.mesh.primitive_plane_add(size=1, location=(-1.95, 3.44, 2.2), rotation=(math.pi / 2, 0, 0)); wg = bpy.context.object; wg.scale = (1.15, 1.45, 1); wg.data.materials.append(mat('sky', '#9FD8FF', emit=4))
for a in ((-1.95, 3.42, 2.2, 0.06, 0.03, 1.45), (-1.95, 3.42, 2.2, 1.15, 0.03, 0.06)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=a[:3]); m_ = bpy.context.object; m_.scale = a[3:]; m_.data.materials.append(mat('mu', '#F5BC42'))
# shelf with books
bpy.ops.mesh.primitive_cube_add(size=1, location=(3.0, 3.3, 1.3)); sh = bpy.context.object; sh.scale = (1.2, 0.4, 0.07); sh.data.materials.append(mat('shelf', '#7A4B22'))
for i, c in enumerate(['#E87524', '#F5BC42', '#4B7BE5', '#E56B6F', '#2E9E5B', '#F5BC42']):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(2.55 + i * 0.17, 3.3, 1.58)); b_ = bpy.context.object; b_.scale = (0.12, 0.28, 0.42 + 0.05 * (i % 3)); b_.data.materials.append(mat('bk%d' % i, c, rough=0.6))
# plant
pot = cyl('pot', 0.22, 0.4, (-3.0, 2.6, 0.2), mat('pot', '#E87524', rough=0.6))
for i in range(6):
    a = i * math.pi / 3; l = sphere('leaf%d' % i, 0.18, (-3.0 + 0.22 * math.cos(a), 2.6 + 0.22 * math.sin(a), 0.85), (0.5, 0.5, 2.2), mat('leaf%d' % i, '#2E9E5B', rough=0.5))
    l.rotation_euler = (0.35 * math.sin(a), -0.35 * math.cos(a), 0)
# desks (low, so characters read as standing behind)
bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 1.3, 0.38)); ds = bpy.context.object; ds.scale = (7, 0.9, 0.06); ds.location.z = 0.0; ds.hide_render = True

# lights
def light(kind, name, loc, energy, col, size=2.0, rot=None):
    l = bpy.data.lights.new(name, kind); l.energy = energy; l.color = col[:3] if len(col) > 3 else col
    if kind == 'AREA': l.size = size
    o = bpy.data.objects.new(name, l); sc.collection.objects.link(o); o.location = loc
    if rot: o.rotation_euler = rot
    return o
tgt = empty('tgt', (0, 0, 1.2))
def aim(o):
    c = o.constraints.new('TRACK_TO'); c.target = tgt; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'
aim(light('AREA', 'key', (-2.6, -3.6, 3.2), 330, TH['key'], 3.0))
aim(light('AREA', 'fill', (3.0, -3.2, 1.6), 110, (0.9, 0.95, 1.0), 3.0))
aim(light('AREA', 'rim', (2.2, 1.6, 3.0), 380, hexc(TH['rim'])[:3], 2.0))
aim(light('AREA', 'rim2', (-2.6, 1.5, 2.6), 200, (1.0, 0.8, 0.5), 2.0))
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = hexc('#1A2440'); w.node_tree.nodes['Background'].inputs[1].default_value = 0.5

# ---------- characters ----------
def make_char(name, x, scale, cfg):
    skin = mat(name + 'skin', cfg['skin'], rough=0.5, sss=0.25); skinD = mat(name + 'skinD', cfg['skinD'], rough=0.5)
    cloth = mat(name + 'cloth', cfg['cloth'], rough=0.75); trim = mat(name + 'trim', cfg['trim'], rough=0.5)
    hair = mat(name + 'hair', cfg['hair'], rough=0.3, coat=0.3)
    root = empty(name, (x, 0, 0)); root.scale = (scale,) * 3
    body = empty(name + 'body', (0, 0, 0), root)
    bpy.ops.mesh.primitive_cone_add(radius1=0.43, radius2=0.27, depth=0.95, location=(0, 0, 0.62), vertices=48); t = bpy.context.object; t.name = name + 'torso'
    smooth(t); t.data.materials.append(cloth); t.parent = body
    sphere(name + 'sh', 0.29, (0, 0, 0.98), (1.0, 0.72, 0.62), cloth, body)
    cyl(name + 'neck', 0.085, 0.2, (0, 0, 1.12), skin, body)
    cfg['detail'](name, body, trim, skin, cloth)
    # legs + shoes
    for sx in (-1, 1):
        cyl(name + 'leg', 0.07, 0.5, (sx * 0.12, 0, 0.15), cfg['legs'], body); sphere(name + 'shoe', 0.09, (sx * 0.12, -0.06, 0.02), (1, 1.4, 0.6), mat(name + 'sh_m', '#1B1B26', rough=0.4), body)
    arms = {}
    for sx, nm in ((-1, 'L'), (1, 'R')):
        sp = empty(name + 'sp' + nm, (sx * 0.3, 0, 0.95), body)
        cyl(name + 'ua' + nm, 0.062, 0.34, (0, 0, -0.17), cloth, sp); sphere(name + 'jt' + nm, 0.068, (0, 0, 0), (1, 1, 1), cloth, sp)
        ep = empty(name + 'ep' + nm, (0, 0, -0.34), sp)
        cyl(name + 'fa' + nm, 0.055, 0.32, (0, 0, -0.16), skin, ep); sphere(name + 'hd' + nm, 0.075, (0, 0, -0.35), (1, 1, 1), skin, ep)
        arms[nm] = (sp, ep)
    hp = empty(name + 'head', (0, 0, 1.58), body)
    R = cfg['R']
    sphere(name + 'skull', R, (0, 0, 0), (1.0, 0.93, 1.0), skin, hp, 64)
    sphere(name + 'jaw', R * 0.82, (0, -0.02, -0.1), (1.0, 0.9, 0.9), skin, hp, 48)
    for sx in (-1, 1):
        sphere(name + 'ear', 0.075, (sx * (R - 0.01), 0, -0.02), (0.45, 0.7, 1.0), skin, hp)
        sphere(name + 'cheek', 0.075, (sx * R * 0.58, -R * 0.82, -R * 0.2), (1.0, 0.3, 0.7), mat(name + 'ch', '#F08A8A', rough=0.6), hp)
    sphere(name + 'nose', 0.045, (0, -R * 0.93, -R * 0.1), (1, 0.8, 0.9), skinD, hp)
    eyes, brows = {}, {}
    for sx, nm in ((-1, 'L'), (1, 'R')):
        eg = empty(name + 'eye' + nm, (sx * R * 0.36, -R * 0.82, R * 0.1), hp)
        sphere('scl', 0.1, (0, 0, 0), (1, 0.7, 1.12), mat(name + 'sclera', '#FFFFFF', rough=0.15), eg)
        ir = empty(name + 'iris' + nm, (0, -0.045, 0), eg)
        sphere('ir', 0.068, (0, 0, 0), (1, 0.5, 1), mat(name + 'irism', cfg['iris'], rough=0.2), ir)
        sphere('pu', 0.037, (0, -0.02, 0), (1, 0.5, 1), mat(name + 'pupm', '#08080C', rough=0.1), ir)
        sphere('hl', 0.017, (0.025, -0.032, 0.03), (1, 0.6, 1), mat(name + 'hlm', '#FFFFFF', emit=6), ir)
        bg = empty(name + 'brow' + nm, (sx * R * 0.36, -R * 0.84, R * 0.46), hp)
        sphere('br', 0.07, (0, 0, 0), (1, 0.28, 0.2), mat(name + 'brm', cfg['brow'], rough=0.5), bg)
        eyes[nm] = (eg, ir); brows[nm] = bg
        if cfg.get('lash'):
            sphere('lash', 0.1, (0, 0.002, 0.045), (1.05, 0.7, 0.2), mat(name + 'lashm', '#14100E', rough=0.5), eg)
    mpos = (0, -R * 0.9, -R * 0.38)
    mo = sphere(name + 'mouth', 0.06, mpos, (1, 0.3, 0.2), mat(name + 'mm', '#3E0C10', rough=0.4), hp)
    sphere(name + 'tongue', 0.035, (0, -0.012, -0.03), (1.2, 0.5, 0.5), mat(name + 'tg', '#E8636B', rough=0.4), mo)
    lips = {}
    for k, (a, wd) in {'smile': (0.045, 0.1), 'flat': (0.01, 0.075), 'worry': (-0.02, 0.065)}.items():
        cu = bpy.data.curves.new(name + k, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.011; cu.bevel_resolution = 3
        sp_ = cu.splines.new('POLY'); sp_.points.add(10)
        for i, p in enumerate(sp_.points):
            u = -1 + 2 * i / 10; p.co = (u * wd, 0, a * u * u - a * 0.5, 1)
        o = bpy.data.objects.new(name + k, cu); sc.collection.objects.link(o); o.parent = hp; o.location = mpos
        o.data.materials.append(mat(name + 'lip' + k, cfg['lip'], rough=0.4)); lips[k] = o
    cfg['hairf'](name, hp, hair, R)
    return dict(root=root, body=body, head=hp, arms=arms, eyes=eyes, brows=brows, mouth=mo, lips=lips, x=x, scale=scale)

def riya_detail(n, body, trim, skin, cloth):
    for sx in (-1, 1):
        sphere(n + 'dupt', 0.1, (sx * 0.2, -0.2, 0.9), (0.9, 0.35, 2.2), trim, body)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.17, minor_radius=0.03, location=(0, -0.05, 1.04)); tr = bpy.context.object; tr.rotation_euler = (math.radians(70), 0, 0); smooth(tr); tr.data.materials.append(trim); tr.parent = body
    sphere(n + 'btn', 0.03, (0, -0.28, 0.82), (1, 1, 1), trim, body)
def riya_hair(n, hp, hair, R):
    sphere(n + 'hcap', R * 1.06, (0, 0.07, 0.04), (1.0, 1.0, 1.0), hair, hp, 56)
    sphere(n + 'bangs', R * 0.78, (0, -R * 0.52, R * 0.5), (1.15, 0.5, 0.5), hair, hp, 40)
    sphere(n + 'bun', 0.17, (0, 0.1, R * 1.1), (1, 1, 1), hair, hp)
    sphere(n + 'bindi', 0.016, (0, -R * 0.93, R * 0.28), (1, 0.6, 1), mat(n + 'bi', '#F5BC42', emit=2), hp)
def aarav_detail(n, body, trim, skin, cloth):
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(sx * 0.13, -0.2, 0.7)); s = bpy.context.object; s.scale = (0.045, 0.02, 0.62); s.rotation_euler = (0.25, 0, sx * -0.05); s.data.materials.append(trim); s.parent = body
    sphere(n + 'collar', 0.2, (0, -0.02, 1.06), (1, 0.6, 0.3), mat(n + 'col', '#F5BC42', rough=0.5), body)
    sphere(n + 'bag', 0.22, (0, 0.25, 0.7), (1, 0.5, 1.3), trim, body)
def aarav_hair(n, hp, hair, R):
    sphere(n + 'hcap', R * 1.05, (0, 0.06, 0.05), (1.0, 1.0, 1.0), hair, hp, 56)
    sphere(n + 'bangs', R * 0.8, (0.04, -R * 0.5, R * 0.52), (1.1, 0.45, 0.45), hair, hp, 40)

RIYA = make_char('Riya', -0.62, 1.0, dict(skin='#F0B58C', skinD='#D79870', cloth='#F58A3A', trim='#F5BC42', hair='#2A1810', legs=mat('rl', '#F5BC42', rough=0.7), iris='#4A2A14', brow='#1E1410', lip='#B84A55', R=0.43, lash=True, detail=riya_detail, hairf=riya_hair))
AARAV = make_char('Aarav', 0.66, 0.84, dict(skin='#E0A57C', skinD='#C48A62', cloth='#3C64B4', trim='#E87524', hair='#1A100B', legs=mat('al', '#26396E', rough=0.7), iris='#3B2415', brow='#1E1410', lip='#A5444C', R=0.48, detail=aarav_detail, hairf=aarav_hair))
CH = {'riya': RIYA, 'aarav': AARAV}

# ---------- camera ----------
cd = bpy.data.cameras.new('cam'); cd.lens = 38; cd.sensor_fit = 'VERTICAL'; cd.sensor_height = 24
cd.dof.use_dof = True; cd.dof.aperture_fstop = 3.2
cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
ct = empty('ct', (0, 0, 1.15)); cd.dof.focus_object = ct
c = cam.constraints.new('TRACK_TO'); c.target = ct; c.track_axis = 'TRACK_NEGATIVE_Z'; c.up_axis = 'UP_Y'

# ---------- animation ----------
L = TL['lines']
def speaker_at(t):
    for l in L:
        if l['start'] <= t < l['start'] + l['dur'] + 0.15: return l
    return None
def env_at(l, t):
    i = (t - l['start']) * 30; i0 = int(i)
    e = l['env']
    return e[min(max(i0, 0), len(e) - 1)] if 0 <= i0 < len(e) else 0.0
def mood_at(who, t):
    last = None
    for l in L:
        if l['who'] == who and l['start'] <= t + 0.3: last = l['mood']
    return last or 'happy'
def key(o, path, idx, val, f):
    o[path][idx] = val if False else None
def kf(o, attr, val, f):
    setattr(o, attr, val); o.keyframe_insert(attr, frame=f)
def kfi(o, attr, idx, val, f):
    v = list(getattr(o, attr)); v[idx] = val; setattr(o, attr, v); o.keyframe_insert(attr, index=idx, frame=f)
def hide(o, h, f):
    o.hide_render = h; o.keyframe_insert('hide_render', frame=f)

nF = int(TMAX * FPS) + 1; sc.frame_start, sc.frame_end = 1, nF
cam_x = 0.0; cam_prev = 0.0
for fi in range(nF):
    t = fi / FPS; f = fi + 1
    sp = speaker_at(t)
    hookp = t < TL['hook']
    for who, ch in CH.items():
        other = 'aarav' if who == 'riya' else 'riya'
        me = bool(sp and sp['who'] == who) and not hookp
        e = env_at(sp, t) if me else 0.0
        md = mood_at(who, t); worried = md == 'worried'
        ph = 0.9 if who == 'riya' else 2.1
        # body
        sway = math.sin(t * 1.6 + ph) * 0.02
        bob = 0.012 * math.sin(t * 2.2 + ph)
        jump = 0.0
        if who == 'aarav' and md == 'happy' and sp and sp['who'] == 'aarav' and sp is L[-1] or (who == 'aarav' and md == 'happy' and any(l['who'] == 'riya' and l['start'] - 0.1 < t < l['start'] + 0.8 and l is L[-1] for l in L)):
            jump = 0.07 * abs(math.sin(t * 7))
        kf(ch['body'], 'location', (0, 0, bob + jump), f) if False else None
        ch['body'].location = (0, 0, bob + jump); ch['body'].keyframe_insert('location', frame=f)
        ch['body'].rotation_euler = (0, 0, sway + (0.08 if me else 0.0) * (1 if who == 'riya' else -1)); ch['body'].keyframe_insert('rotation_euler', frame=f)
        # head
        face_other = 0.28 * (1 if who == 'riya' else -1)
        nod = (0.09 * math.sin(t * 6.5) * e) if me else 0.04 * math.sin(t * 1.3 + ph)
        hx = nod + (0.14 if worried else -0.02) + (0.05 if (not me and sp and not hookp) else 0)
        hz = (face_other * (0.3 if me else 1.0)) if (sp and not hookp) else 0.0
        hy = 0.05 * math.sin(t * 1.1 + ph) + (0.06 if me else 0) * math.sin(t * 3)
        ch['head'].rotation_euler = (hx, hy, hz); ch['head'].keyframe_insert('rotation_euler', frame=f)
        # eyes: look at other, blink
        blink = 1.0
        bt_ = (t + ph * 0.7) % 3.4
        if bt_ < 0.14: blink = max(0.08, abs(bt_ - 0.07) / 0.07)
        sq = 0.82 if (md == 'happy' and me and e > 0.3) else 1.0
        look = (-0.03 if who == 'riya' else 0.03) if sp else 0.0
        for nm in 'LR':
            eg, ir = ch['eyes'][nm]
            eg.scale = (1, 1, blink * sq); eg.keyframe_insert('scale', frame=f)
            ir.location = (look + (0.012 * math.sin(t * 0.8 + ph)), -0.045, 0.01 if worried else 0.0); ir.keyframe_insert('location', frame=f)
        # brows
        for nm, s_ in (('L', 1), ('R', -1)):
            b = ch['brows'][nm]
            r = ch['head'].location  # unused
            tilt = (0.5 if worried else (-0.08 + (0.12 * e if me else 0.0))) * s_
            bz0 = 0.43 * (0.43 if who == 'riya' else 0.48) / 0.43 * 1.0
            b.rotation_euler = (0, tilt, 0); b.keyframe_insert('rotation_euler', frame=f)
            b.location = (b.location[0], b.location[1], (0.46 + (0.03 if worried else 0.0) + (0.02 * e if me else 0.0)) * (0.43 if who == 'riya' else 0.48)); b.keyframe_insert('location', frame=f)
        # mouth
        open_ = e if me else 0.0
        mo = ch['mouth']; mo.scale = (1.25 + (0.5 if md == 'happy' else 0.0) * min(1, open_ * 1.4), 0.3, 0.2 + 1.5 * open_); mo.keyframe_insert('scale', frame=f)
        speaking_open = open_ > 0.12
        hide(mo, not speaking_open, f)
        key_l = 'worry' if worried else ('smile' if md == 'happy' else 'flat')
        for k, o in ch['lips'].items(): hide(o, speaking_open or k != key_l, f)
        # arms
        for nm, s_ in (('L', -1), ('R', 1)):
            spv, epv = ch['arms'][nm]
            if me:
                g = 0.6 + 0.45 * math.sin(t * 3.1 + (0 if nm == 'L' else 1.7)) * (0.6 + 0.8 * e)
                gg = g if nm == 'R' else 0.2; spv.rotation_euler = (-0.35 - 0.3 * gg, 0, s_ * -0.3); epv.rotation_euler = (-0.6 - 0.5 * gg, 0, 0)
            else:
                spv.rotation_euler = (0.04 * math.sin(t * 1.4 + ph), 0, s_ * -0.08); epv.rotation_euler = (-0.12, 0, 0)
            if worried and not me: spv.rotation_euler = (-0.45, 0, s_ * 0.1); epv.rotation_euler = (-1.5, 0, 0)  # hands together
            spv.keyframe_insert('rotation_euler', frame=f); epv.keyframe_insert('rotation_euler', frame=f)
    # camera: slow push-in and lean toward the speaker
    target = (-0.18 if sp and sp['who'] == 'riya' else (0.2 if sp else 0.0)) if not hookp else 0.0
    cam_x += (target - cam_x) * 0.12
    zoom = 6.4 - 0.6 * min(1, t / max(1.0, TMAX))
    cam.location = (cam_x * 0.5, -zoom, 1.35); cam.keyframe_insert('location', frame=f)
    ct.location = (cam_x * 0.4, 0, 1.0); ct.keyframe_insert('location', frame=f)
os.makedirs(os.path.join(outdir, 'f3d'), exist_ok=True)
if ONLY:
    for s in ONLY:
        sc.frame_set(int(round(s * FPS)) + 1); sc.render.filepath = os.path.join(outdir, 'still_%s.png' % s); bpy.ops.render.render(write_still=True)
else:
    sc.render.filepath = os.path.join(outdir, 'f3d', 'f_'); bpy.ops.render.render(animation=True)
