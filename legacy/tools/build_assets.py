import math
import os
import random

import bmesh
import bpy
from mathutils import Euler, Vector

try:
    _HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:
    _HERE = os.path.abspath("tools")
OUT = os.path.abspath(os.path.join(_HERE, "..", "public", "models"))
os.makedirs(OUT, exist_ok=True)
random.seed(9)


def clear_scene():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.curves):
        for item in list(coll):
            coll.remove(item)


def make_image(name, size, paint):
    img = bpy.data.images.new(name, width=size, height=size, alpha=True)
    pixels = [0.0] * (size * size * 4)
    for y in range(size):
        for x in range(size):
            r, g, b, a = paint(x, y, size)
            i = (y * size + x) * 4
            pixels[i] = r
            pixels[i + 1] = g
            pixels[i + 2] = b
            pixels[i + 3] = a
    img.pixels = pixels
    img.pack()
    return img


def principled(name, color, roughness=0.7, metallic=0.0, image=None, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if image is not None:
        tex = nodes.new("ShaderNodeTexImage")
        tex.image = image
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha:
            links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
            mat.blend_method = "CLIP"
            mat.alpha_threshold = 0.35
            mat.shadow_method = "CLIP"
    return mat


def assign(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def shade(obj):
    mesh = obj.data
    if hasattr(mesh, "use_auto_smooth"):
        mesh.use_auto_smooth = True
    for poly in mesh.polygons:
        poly.use_smooth = True


def box(name, size, loc, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    assign(obj, mat)
    return obj


def cyl(name, radius, depth, loc, mat, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, mat)
    shade(obj)
    return obj


def cone(name, r1, r2, depth, loc, mat, rot=(0, 0, 0), verts=12):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, mat)
    shade(obj)
    return obj


def plane(name, size, loc, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (size[0], size[1], 1)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    assign(obj, mat)
    return obj


def join(name, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    # Drop the origin to the ground under the bounds.
    min_z = min((obj.matrix_world @ Vector(corner)).z for corner in obj.bound_box)
    obj.location.z -= min_z
    bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
    return obj


def export_selected(path, objects):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
        for child in obj.children_recursive:
            child.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_yup=True,
    )


def bark_paint(x, y, size):
    ridge = 0.5 + 0.5 * math.sin(x * 0.42 + math.sin(y * 0.08) * 1.4)
    crack = 0.18 if (x + int(6 * math.sin(y * 0.2))) % 11 < 2 else 0.0
    grain = ((x * 13 + y * 7) % 17) / 17
    v = 0.22 + ridge * 0.16 + grain * 0.05 - crack
    return (v * 1.15, v * 0.78, v * 0.48, 1.0)


def needle_paint(x, y, size):
    cx = size * 0.5
    stem = abs(x - cx) < 2.4 and 3 < y < size - 3
    needle = False
    shade = 0.0
    if 5 < y < size - 5:
        reach = size * (0.16 + 0.34 * (y / size))
        side = abs(x - cx)
        wave = math.sin(y * 0.55 + x * 0.2)
        if side < reach and wave > -0.15 and ((x * 3 + y) % 4) != 0:
            needle = True
            shade = 0.04 + ((x * 5 + y) % 9) * 0.012
    if not stem and not needle:
        return (0, 0, 0, 0)
    if stem:
        return (0.12, 0.16, 0.08, 1.0)
    return (0.08, 0.22 + shade, 0.09, 1.0)


def paint_dirt(x, y, size):
    n = math.sin(x * 0.17) * math.cos(y * 0.13) * 0.5 + 0.5
    speck = ((x * 13 + y * 7) % 19) / 19
    rust = 0.18 if speck > 0.92 else 0.0
    v = 0.42 + n * 0.08 - rust
    return (v, v * 0.97, v * 0.9, 1.0)


def cloth_paint(x, y, size):
    weave = 0.04 if (x // 3 + y // 3) % 2 == 0 else 0.0
    v = 0.12 + weave
    return (v, v + 0.01, v + 0.015, 1.0)


def bevel(obj, width=0.02, segments=3):
    mod = obj.modifiers.new("Bevel", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    shade(obj)
    return obj


def sphere(name, radius, loc, mat, segments=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments, ring_count=rings, radius=radius, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    assign(obj, mat)
    shade(obj)
    return obj


def sculpt_sedan(mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.05, 0.78))
    obj = bpy.context.active_object
    obj.name = "Body"
    obj.scale = (1.78, 4.15, 1.05)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.subdivide(number_cuts=3)
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh = obj.data
    for vert in mesh.vertices:
        x, y, z = vert.co
        # Nose drops, cabin rises, roof pinches in.
        if y < -1.15:
            vert.co.z -= 0.16
            vert.co.x *= 0.96
        if y > 1.35:
            vert.co.z -= 0.08
        if z > 1.05 and -0.55 < y < 1.15:
            vert.co.z += 0.28
            vert.co.x *= 0.9
        if z > 1.35:
            vert.co.x *= 0.92
        # Wheel arches.
        for wy in (-1.35, 1.35):
            if abs(y - wy) < 0.42 and z < 0.55 and abs(x) > 0.55:
                vert.co.z += 0.16
    mesh.update()
    assign(obj, mat)
    shade(obj)
    bevel(obj, 0.025, 2)
    return obj


def build():
    clear_scene()
    bark = make_image("bark", 512, bark_paint)
    needles = make_image("needles", 512, needle_paint)
    dirt = make_image("carpaint", 256, paint_dirt)
    cloth = make_image("sleeve", 128, cloth_paint)

    mat_bark = principled("Bark", (0.18, 0.12, 0.08), 0.92, image=bark)
    mat_needle = principled("Needles", (0.07, 0.16, 0.08), 0.85, image=needles, alpha=True)
    mat_paint = principled("CarPaint", (0.55, 0.53, 0.48), 0.48, 0.28, image=dirt)
    mat_glass = principled("Glass", (0.05, 0.07, 0.08), 0.12, 0.1)
    mat_glass.blend_method = "BLEND"
    mat_rubber = principled("Rubber", (0.03, 0.03, 0.03), 0.9)
    mat_metal = principled("Metal", (0.45, 0.47, 0.48), 0.32, 0.8)
    mat_rust = principled("Rust", (0.28, 0.12, 0.06), 0.78, 0.2)
    mat_dark = principled("Dark", (0.04, 0.04, 0.045), 0.55, 0.3)
    mat_wood = principled("Wood", (0.28, 0.18, 0.1), 0.8)
    mat_blade = principled("Blade", (0.75, 0.78, 0.8), 0.22, 0.9)
    mat_glove = principled("Glove", (0.05, 0.05, 0.05), 0.7)
    mat_sleeve = principled("Sleeve", (0.1, 0.1, 0.11), 0.86, image=cloth)
    mat_skin = principled("Skin", (0.45, 0.52, 0.4), 0.78)
    mat_shirt = principled("Shirt", (0.12, 0.14, 0.16), 0.9)
    mat_pants = principled("Pants", (0.08, 0.09, 0.1), 0.92)
    mat_lamp = principled("Lamp", (1.0, 0.86, 0.6), 0.3)
    bsdf = next(n for n in mat_lamp.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Emission Color"].default_value = (1.0, 0.82, 0.5, 1)
    bsdf.inputs["Emission Strength"].default_value = 6.0
    mat_cabin = principled("CabinWood", (0.32, 0.22, 0.13), 0.84, image=bark)
    mat_sign = principled("Sign", (0.82, 0.7, 0.28), 0.55)

    # Pine. Trunk stays round; the crown is layered needle sprays, not flat cones.
    trunk = cone("Trunk", 0.32, 0.11, 8.6, (0, 0, 4.3), mat_bark, verts=28)
    cards = [trunk]
    for i in range(18):
        ang = i * 1.7
        branch = cyl(
            f"Branch{i}",
            0.035,
            1.1 + (i % 4) * 0.15,
            (math.cos(ang) * 0.35, math.sin(ang) * 0.35, 2.4 + i * 0.28),
            mat_bark,
            rot=(math.radians(68), 0, ang),
            verts=8,
        )
        cards.append(branch)
    for i in range(64):
        z = 1.9 + i * 0.105
        width = 3.15 - i * 0.038
        yaw = i * 0.73
        tilt = math.radians(58 + (i % 6) * 3)
        card = plane(f"Needles{i}", (width, 1.55), (0, 0, z), mat_needle, rot=(tilt, 0, yaw))
        cards.append(card)
        card2 = plane(f"NeedlesB{i}", (width * 0.82, 1.25), (0, 0, z + 0.05), mat_needle, rot=(tilt - 0.18, 0.12, yaw + 0.62))
        cards.append(card2)
        card3 = plane(f"NeedlesC{i}", (width * 0.7, 1.05), (0, 0, z + 0.02), mat_needle, rot=(tilt + 0.2, -0.08, yaw + 1.2))
        cards.append(card3)
    pine = join("Pine", cards)
    export_selected(os.path.join(OUT, "pine.glb"), [pine])

    # Broken sedan with a real nose, glass, and round lamps. Hood stays separate.
    parts = []
    parts.append(bevel(box("Body", (1.82, 4.2, 0.5), (0, 0.12, 0.56), mat_paint), 0.08, 4))
    parts.append(bevel(box("Nose", (1.7, 0.7, 0.28), (0, -1.85, 0.72), mat_paint), 0.06, 3))
    parts.append(bevel(box("Deck", (1.7, 0.85, 0.16), (0, 1.7, 0.92), mat_paint), 0.04, 3))
    parts.append(bevel(box("Rocker", (1.9, 3.9, 0.12), (0, 0.05, 0.32), mat_dark), 0.03, 2))
    parts.append(bevel(box("Cabin", (1.58, 1.7, 0.52), (0, 0.38, 1.16), mat_glass), 0.05, 3))
    parts.append(bevel(box("Windshield", (1.5, 0.08, 0.5), (0, -0.52, 1.18), mat_glass, rot=(math.radians(-28), 0, 0)), 0.01, 2))
    parts.append(bevel(box("Roof", (1.5, 1.45, 0.07), (0, 0.42, 1.46), mat_paint), 0.03, 3))
    hood = bevel(box("Hood", (1.62, 1.35, 0.05), (0, -1.55, 1.22), mat_paint, rot=(math.radians(-62), 0, 0)), 0.02, 2)
    parts.append(hood)
    parts.append(bevel(box("Engine", (1.05, 0.8, 0.28), (0, -1.2, 0.9), mat_rust), 0.03, 2))
    parts.append(cyl("Intake", 0.11, 0.16, (0.12, -1.15, 1.08), mat_metal, verts=18))
    parts.append(bevel(box("Bumper", (1.86, 0.16, 0.18), (0, -2.28, 0.38), mat_dark), 0.04, 3))
    parts.append(bevel(box("BumperR", (1.8, 0.14, 0.16), (0, 2.24, 0.38), mat_dark), 0.03, 2))
    parts.append(cyl("LampL", 0.11, 0.08, (-0.58, -2.26, 0.7), mat_lamp, rot=(math.radians(90), 0, 0), verts=20))
    parts.append(cyl("LampR", 0.11, 0.08, (0.58, -2.26, 0.7), mat_lamp, rot=(math.radians(90), 0, 0), verts=20))
    parts.append(box("TailL", (0.26, 0.05, 0.1), (-0.64, 2.22, 0.74), mat_lamp))
    parts.append(box("TailR", (0.26, 0.05, 0.1), (0.64, 2.22, 0.74), mat_lamp))
    parts.append(bevel(box("MirrorL", (0.06, 0.14, 0.09), (-0.9, -0.4, 1.2), mat_dark), 0.015, 2))
    parts.append(bevel(box("MirrorR", (0.06, 0.14, 0.09), (0.9, -0.4, 1.2), mat_dark), 0.015, 2))
    parts.append(box("Grille", (0.9, 0.04, 0.14), (0, -2.24, 0.58), mat_metal))
    for sx in (-0.92, 0.92):
        for sy in (-1.35, 1.35):
            parts.append(cyl("Wheel", 0.33, 0.2, (sx, sy, 0.33), mat_rubber, rot=(0, math.radians(90), 0), verts=32))
            parts.append(cyl("Hub", 0.17, 0.22, (sx * 1.02, sy, 0.33), mat_metal, rot=(0, math.radians(90), 0), verts=20))
    sedan_root = bpy.data.objects.new("Sedan", None)
    bpy.context.scene.collection.objects.link(sedan_root)
    for part in parts:
        part.parent = sedan_root
    export_selected(os.path.join(OUT, "sedan.glb"), [sedan_root])

    # Weapons built along +Y. The game keeps its own first-person rig; these are the detailed sources.
    blade = bevel(box("Blade", (0.006, 0.3, 0.032), (0, 0.22, 0.03), mat_blade), 0.002, 2)
    tip = cone("Tip", 0.016, 0.0, 0.08, (0, 0.4, 0.03), mat_blade, rot=(math.radians(90), 0, 0), verts=12)
    guard = bevel(box("Guard", (0.09, 0.014, 0.02), (0, 0.055, 0.02), mat_metal), 0.003, 2)
    handle = cyl("Handle", 0.016, 0.13, (0, -0.03, 0.016), mat_wood, rot=(math.radians(90), 0, 0), verts=16)
    palm = sphere("Glove", 0.045, (0.01, -0.02, 0.0), mat_glove, 16, 12)
    sleeve = cyl("Sleeve", 0.04, 0.34, (0.02, -0.24, -0.03), mat_sleeve, rot=(math.radians(82), 0, 0), verts=18)
    knife = join("KnifeArm", [blade, tip, guard, handle, palm, sleeve])
    export_selected(os.path.join(OUT, "knife.glb"), [knife])

    slide = bevel(box("Slide", (0.036, 0.21, 0.042), (0, 0.02, 0.042), mat_metal), 0.004, 3)
    frame = bevel(box("Frame", (0.032, 0.15, 0.028), (0, 0.0, 0.012), mat_dark), 0.003, 2)
    grip = bevel(box("Grip", (0.032, 0.048, 0.11), (0, -0.05, -0.05), mat_wood, rot=(math.radians(14), 0, 0)), 0.006, 3)
    barrel = cyl("Barrel", 0.009, 0.055, (0, 0.145, 0.04), mat_metal, rot=(math.radians(90), 0, 0), verts=18)
    sight = box("Sight", (0.008, 0.012, 0.012), (0, 0.12, 0.068), mat_dark)
    pglove = sphere("PGlove", 0.04, (0.0, -0.03, -0.03), mat_glove, 16, 10)
    psleeve = cyl("PSleeve", 0.042, 0.26, (0.02, -0.2, -0.05), mat_sleeve, rot=(math.radians(70), 0, 0), verts=18)
    pistol = join("PistolArm", [slide, frame, grip, barrel, sight, pglove, psleeve])
    export_selected(os.path.join(OUT, "pistol.glb"), [pistol])

    body = bevel(box("RifleBody", (0.042, 0.52, 0.065), (0, 0.04, 0.02), mat_dark), 0.004, 3)
    stock = bevel(box("Stock", (0.038, 0.22, 0.085), (0, -0.3, -0.01), mat_wood), 0.008, 3)
    rb = cyl("RifleBarrel", 0.011, 0.3, (0, 0.44, 0.03), mat_metal, rot=(math.radians(90), 0, 0), verts=18)
    gas = cyl("Gas", 0.008, 0.16, (0, 0.32, 0.055), mat_dark, rot=(math.radians(90), 0, 0), verts=12)
    mag = bevel(box("Mag", (0.028, 0.07, 0.13), (0, 0.02, -0.07), mat_dark), 0.004, 2)
    rglove = sphere("RGlove", 0.04, (0.01, -0.02, -0.02), mat_glove, 16, 10)
    rsleeve = cyl("RSleeve", 0.042, 0.28, (0.03, -0.22, -0.04), mat_sleeve, rot=(math.radians(74), 0, 0), verts=18)
    rifle = join("RifleArm", [body, stock, rb, gas, mag, rglove, rsleeve])
    export_selected(os.path.join(OUT, "rifle.glb"), [rifle])

    # Walker kept in named parts so the run can swing the legs.
    walker_root = bpy.data.objects.new("Walker", None)
    bpy.context.scene.collection.objects.link(walker_root)
    torso = sphere("Torso", 0.22, (0, 0, 1.2), mat_shirt, 24, 16)
    torso.scale = (0.95, 0.62, 1.25)
    bpy.context.view_layer.objects.active = torso
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    neck = cyl("Neck", 0.055, 0.1, (0, 0.01, 1.48), mat_skin, verts=14)
    head = sphere("Head", 0.13, (0, 0.02, 1.64), mat_skin, 28, 18)
    jaw = sphere("Jaw", 0.07, (0, 0.07, 1.54), mat_skin, 16, 12)
    hips = bevel(box("Hips", (0.32, 0.2, 0.16), (0, 0, 0.9), mat_pants), 0.03, 2)
    leg_l = cyl("LegL", 0.07, 0.42, (-0.09, 0, 0.62), mat_pants, verts=16)
    leg_r = cyl("LegR", 0.07, 0.42, (0.09, 0, 0.62), mat_pants, verts=16)
    shin_l = cyl("ShinL", 0.055, 0.4, (-0.09, 0.01, 0.24), mat_pants, verts=14)
    shin_r = cyl("ShinR", 0.055, 0.4, (0.09, 0.01, 0.24), mat_pants, verts=14)
    shoe_l = bevel(box("ShoeL", (0.11, 0.24, 0.07), (-0.09, 0.05, 0.04), mat_dark), 0.015, 2)
    shoe_r = bevel(box("ShoeR", (0.11, 0.24, 0.07), (0.09, 0.05, 0.04), mat_dark), 0.015, 2)
    arm_l = cyl("ArmL", 0.045, 0.32, (-0.26, 0.08, 1.28), mat_skin, rot=(math.radians(55), 0, math.radians(-12)), verts=14)
    arm_r = cyl("ArmR", 0.045, 0.32, (0.26, 0.08, 1.28), mat_skin, rot=(math.radians(55), 0, math.radians(12)), verts=14)
    fore_l = cyl("ForeL", 0.038, 0.3, (-0.32, 0.28, 1.05), mat_skin, rot=(math.radians(78), 0, 0), verts=12)
    fore_r = cyl("ForeR", 0.038, 0.3, (0.32, 0.28, 1.05), mat_skin, rot=(math.radians(78), 0, 0), verts=12)
    hand_l = sphere("HandL", 0.045, (-0.34, 0.44, 0.96), mat_skin, 12, 8)
    hand_r = sphere("HandR", 0.045, (0.34, 0.44, 0.96), mat_skin, 12, 8)
    eye_l = sphere("EyeL", 0.02, (-0.042, 0.12, 1.66), mat_lamp, 12, 8)
    eye_r = sphere("EyeR", 0.02, (0.042, 0.12, 1.66), mat_lamp, 12, 8)
    for part in (torso, neck, head, jaw, hips, leg_l, leg_r, arm_l, arm_r, eye_l, eye_r):
        part.parent = walker_root
    for child, parent in ((shin_l, leg_l), (shoe_l, leg_l), (shin_r, leg_r), (shoe_r, leg_r), (fore_l, arm_l), (hand_l, arm_l), (fore_r, arm_r), (hand_r, arm_r)):
        child.parent = parent
        child.matrix_parent_inverse = parent.matrix_world.inverted()
    export_selected(os.path.join(OUT, "walker.glb"), [walker_root])

    # Log cabin. Round courses, door gap on -Y.
    logs = []
    for i in range(8):
        z = 0.22 + i * 0.32
        logs.append(cyl(f"WallL{i}", 0.16, 8.1, (-5.0, 0, z), mat_cabin, rot=(math.radians(90), 0, 0), verts=14))
        logs.append(cyl(f"WallR{i}", 0.16, 8.1, (5.0, 0, z), mat_cabin, rot=(math.radians(90), 0, 0), verts=14))
        logs.append(cyl(f"WallB{i}", 0.16, 10.2, (0, 4.0, z), mat_cabin, rot=(0, math.radians(90), 0), verts=14))
        if i < 7:
            logs.append(cyl(f"FrontL{i}", 0.16, 3.7, (-3.15, -4.0, z), mat_cabin, rot=(0, math.radians(90), 0), verts=14))
            logs.append(cyl(f"FrontR{i}", 0.16, 3.7, (3.15, -4.0, z), mat_cabin, rot=(0, math.radians(90), 0), verts=14))
    roof = bevel(box("Roof", (11.2, 9.0, 0.16), (0, 0, 2.72), mat_wood), 0.03, 2)
    logs.append(roof)
    cabin = join("Cabin", logs)
    export_selected(os.path.join(OUT, "cabin.glb"), [cabin])

    board = bevel(box("Board", (4.4, 0.1, 2.2), (0, 0, 2.5), mat_sign), 0.02, 2)
    post_l = cyl("PostL", 0.07, 2.5, (-1.6, 0, 1.25), mat_wood, verts=12)
    post_r = cyl("PostR", 0.07, 2.5, (1.6, 0, 1.25), mat_wood, verts=12)
    bill = join("Billboard", [board, post_l, post_r])
    export_selected(os.path.join(OUT, "billboard.glb"), [bill])

    pole = cyl("Pole", 0.035, 2.15, (0, 0, 1.08), mat_metal, verts=14)
    diamond = bevel(box("Diamond", (0.72, 0.04, 0.72), (0, 0, 2.18), mat_sign, rot=(0, math.radians(45), 0)), 0.01, 2)
    sign = join("Sign", [pole, diamond])
    export_selected(os.path.join(OUT, "sign.glb"), [sign])

    names = sorted(os.listdir(OUT))
    for name in names:
        path = os.path.join(OUT, name)
        print(name, os.path.getsize(path))


build()
